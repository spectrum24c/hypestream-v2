import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { api } from '../api/endpoints';
import type { Flags, MediaType, PlayResponse, SeasonDetail, SubjectDetail } from '../api/types';
import HypePlayer from '../player/HypePlayer';
import Spinner from '../components/Spinner';
import { probeCapabilities, type Capabilities } from '../lib/capabilities';
import { useHref } from '../i18n/useHref';
import { findProgress, saveProgress } from '../lib/library';

function positiveInt(value: string | null): number | null {
  if (!value) return null;
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : null;
}

export default function Watch() {
  const { type, id } = useParams();
  const [params] = useSearchParams();
  const href = useHref();
  const mediaType: MediaType = type === 'tv' ? 'tv' : 'movie';

  const season = mediaType === 'tv' ? positiveInt(params.get('season')) : null;
  const episode = mediaType === 'tv' ? positiveInt(params.get('episode')) : null;

  const [play, setPlay] = useState<PlayResponse | null>(null);
  const [flags, setFlags] = useState<Flags | null>(null);
  const [caps, setCaps] = useState<Capabilities | null>(null);
  const [subject, setSubject] = useState<SubjectDetail | null>(null);
  const [guide, setGuide] = useState<SeasonDetail | null>(null);
  const [index, setIndex] = useState(0);
  // Remember which source failed so a fallback is not reported as an error.
  const [fatal, setFatal] = useState<{ reason: string; index: number } | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    probeCapabilities().then((result) => {
      if (alive) setCaps(result);
    });
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    if (!id) return;
    const controller = new AbortController();
    setPlay(null);
    setIndex(0);
    setFatal(null);
    setError(null);
    setSubject(null);
    Promise.all([
      api.play(mediaType, id, controller.signal),
      api.flags(controller.signal),
      api.subject(mediaType, id, controller.signal).catch(() => null)
    ])
      .then(([playData, flagData, subjectData]) => {
        setPlay(playData);
        setFlags(flagData);
        setSubject(subjectData);
      })
      .catch((err) => {
        if (err.name !== 'AbortError') setError(err.message);
      });
    return () => controller.abort();
  }, [mediaType, id]);

  // The episode guide drives prev/next and the on-screen episode name.
  useEffect(() => {
    if (!id || season === null) {
      setGuide(null);
      return;
    }
    const controller = new AbortController();
    api
      .season(id, season, controller.signal)
      .then(setGuide)
      .catch(() => setGuide(null));
    return () => controller.abort();
  }, [id, season]);

  const sources = useMemo(() => {
    if (!play) return [];
    return play.sources.filter((source) => source.playbackType !== 'dash' || flags?.dash !== false);
  }, [play, flags]);

  const source = sources[Math.min(index, Math.max(sources.length - 1, 0))];
  const current = guide?.episodes.find((item) => item.number === episode) ?? null;
  const previous = guide && episode ? guide.episodes.find((item) => item.number === episode - 1) : null;
  const next = guide && episode ? guide.episodes.find((item) => item.number === episode + 1) : null;

  const startAt = useMemo(
    () => (id ? findProgress(mediaType, id, season, episode)?.position ?? 0 : 0),
    [id, mediaType, season, episode]
  );

  // The handler stays stable so the player is not torn down and rebuilt every
  // render; the live index and source count are read through refs.
  const indexRef = useRef(0);
  const sourceCountRef = useRef(0);
  indexRef.current = index;
  sourceCountRef.current = sources.length;

  const handleFatal = useCallback((reason: string) => {
    const at = indexRef.current;
    setFatal({ reason, index: at });
    if (at + 1 < sourceCountRef.current) setIndex(at + 1);
  }, []);

  const handleTime = useCallback(
    (position: number, duration: number) => {
      if (!id || !duration || position < 5) return;
      saveProgress({
        id,
        type: mediaType,
        title: subject?.title ?? id,
        poster: subject?.poster ?? null,
        backdrop: subject?.backdrop ?? null,
        season,
        episode,
        position,
        duration
      });
    },
    [id, mediaType, season, episode, subject]
  );

  if (error) return <p className="px-5 py-10 text-sm text-hype-400 sm:px-8">{error}</p>;
  if (!play) return <Spinner label="Preparing playback" />;

  const heading = subject?.title ?? `Title ${id}`;
  const subheading =
    season !== null && episode !== null
      ? `S${season} · E${episode}${current ? ` — ${current.name}` : ''}`
      : subject?.year ?? null;

  return (
    <div className="mx-auto max-w-5xl space-y-6 px-5 py-8 sm:px-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link to={href(`/title/${mediaType}/${id}`)} className="text-sm text-white/50 hover:text-white">
          Back to title
        </Link>
        <p className="text-[11px] uppercase tracking-widest text-white/30">
          session {play.playSessionId.slice(0, 14)}
        </p>
      </div>

      <div className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight">{heading}</h1>
        {subheading ? <p className="text-xs uppercase tracking-widest text-white/40">{subheading}</p> : null}
      </div>

      {source ? (
        // Remount per episode: the same element with a new resume point would
        // keep playing the episode that is already loaded.
        <HypePlayer
          key={`${mediaType}-${id}-${season ?? 'm'}-${episode ?? 'm'}`}
          source={source}
          poster={subject?.backdrop}
          onFatal={handleFatal}
          startAt={startAt}
          onTime={handleTime}
        />
      ) : (
        <div className="rounded-3xl border border-white/10 bg-white/5 p-8 text-sm text-white/50">
          No playable source for this runtime.
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2">
        {sources.map((item, i) => (
          <button
            key={item.sourceId}
            type="button"
            onClick={() => {
              setFatal(null);
              setIndex(i);
            }}
            className={`rounded-full px-3 py-1.5 text-xs transition ${
              i === index ? 'bg-white text-ink-950' : 'bg-white/5 text-white/60 hover:text-white'
            }`}
          >
            {item.label}
          </button>
        ))}
        {fatal ? (
          <span className="text-[11px] text-hype-400">
            {fatal.index === index ? `playback error: ${fatal.reason}` : `fallback after ${fatal.reason}`}
          </span>
        ) : null}
      </div>

      {season !== null && episode !== null ? (
        <div className="flex flex-wrap items-center gap-2">
          {previous ? (
            <Link to={href(`/watch/tv/${id}?season=${season}&episode=${previous.number}`)} className="btn-ghost !px-4 !py-2 !text-xs">
              ← E{previous.number} {previous.name}
            </Link>
          ) : null}
          {next ? (
            <Link
              to={href(`/watch/tv/${id}?season=${season}&episode=${next.number}`)}
              className="btn-primary !px-4 !py-2 !text-xs"
            >
              Next: E{next.number} {next.name} →
            </Link>
          ) : (
            <Link to={href(`/title/tv/${id}`)} className="btn-ghost !px-4 !py-2 !text-xs">
              End of season · back to episodes
            </Link>
          )}
        </div>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-2">
        <section className="space-y-2 rounded-2xl border border-white/10 bg-white/[0.03] p-4">
          <h2 className="text-xs font-semibold uppercase tracking-widest text-white/40">Playback handoff</h2>
          <dl className="space-y-1 text-xs text-white/60">
            <div className="flex justify-between gap-4">
              <dt>engine</dt>
              <dd className="text-white/80">{source?.playbackType ?? 'n/a'}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt>signed header</dt>
              <dd className="truncate text-white/80">{source?.signHeaderKey ?? 'n/a'}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt>cookie</dt>
              <dd className="truncate font-mono text-[10px] text-white/50">{source?.signCookie?.slice(0, 16)}…</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt>gate</dt>
              <dd className="text-white/80">{play.gate.limited ? 'limited' : 'open'}</dd>
            </div>
          </dl>
        </section>

        <section className="space-y-2 rounded-2xl border border-white/10 bg-white/[0.03] p-4">
          <h2 className="text-xs font-semibold uppercase tracking-widest text-white/40">Runtime probe</h2>
          <dl className="space-y-1 text-xs text-white/60">
            {[
              ['mse', caps?.mse],
              ['hls native', caps?.hlsNative],
              ['dash h264', caps?.dashH264],
              ['dash h265', caps?.dashH265],
              ['dash av1', caps?.dashAV1],
              ['h264 smooth', caps?.h264.smooth]
            ].map(([label, value]) => (
              <div key={String(label)} className="flex justify-between gap-4">
                <dt>{String(label)}</dt>
                <dd className={value ? 'text-emerald-400' : 'text-white/40'}>
                  {value === null || value === undefined ? 'unknown' : value ? 'yes' : 'no'}
                </dd>
              </div>
            ))}
          </dl>
        </section>
      </div>
    </div>
  );
}
