import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { api } from '../api/endpoints';
import type { Flags, MediaType, PlayResponse, SeasonDetail, SubjectDetail, WatchProviders } from '../api/types';
import HypePlayer from '../player/HypePlayer';
import Icon from '../components/Icon';
import Spinner from '../components/Spinner';
import { probeCapabilities, type Capabilities } from '../lib/capabilities';
import { useHref } from '../i18n/useHref';
import { findProgress, saveProgress } from '../lib/library';

const PROVIDER_GROUPS = [
  ['flatrate', 'Included with'],
  ['free', 'Free'],
  ['rent', 'Rent'],
  ['buy', 'Buy']
] as const;

function ProviderList({ providers }: { providers: WatchProviders }) {
  return (
    <div className="space-y-2.5">
      {PROVIDER_GROUPS.map(([key, label]) => {
        const list = providers[key];
        if (!list.length) return null;
        return (
          <div key={key} className="flex flex-wrap items-center gap-2">
            <span className="w-[92px] shrink-0 text-[11px] uppercase tracking-wide text-mist-600">{label}</span>
            {list.map((provider) => (
              <a
                key={`${key}-${provider.name}`}
                href={providers.link ?? undefined}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 rounded-full border border-paper/15 px-3 py-1.5 text-xs text-paper/85 transition-colors hover:border-lamp-500/60 hover:text-paper"
              >
                {provider.logo ? (
                  <img src={provider.logo} alt="" loading="lazy" className="h-4 w-4 rounded-[3px]" />
                ) : null}
                {provider.name}
              </a>
            ))}
          </div>
        );
      })}
    </div>
  );
}

function positiveInt(value: string | null): number | null {
  if (!value) return null;
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : null;
}

export default function Watch() {
  const { type, id } = useParams();
  const [params] = useSearchParams();
  const href = useHref();
  const mediaType: MediaType = type === 'tv' ? 'tv' : type === 'archive' ? 'archive' : 'movie';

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
      api.play(mediaType, id, { season, episode }, controller.signal),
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
  }, [mediaType, id, season, episode]);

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

  if (error) return <p className="px-5 py-10 text-sm text-danger sm:px-8">{error}</p>;
  if (!play) return <Spinner label="Preparing playback" />;

  const heading = subject?.title ?? `Title ${id}`;
  const subheading =
    season !== null && episode !== null
      ? `Season ${season}, episode ${episode}${current ? `: ${current.name}` : ''}`
      : subject?.year ?? null;

  return (
    <div className="mx-auto max-w-5xl space-y-7 px-5 py-8 sm:px-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link to={href(`/title/${mediaType}/${id}`)} className="inline-flex items-center gap-2 text-sm text-mist-400 transition-colors hover:text-paper">
          <Icon name="arrow-left" className="h-4 w-4" />
          Back to title
        </Link>
      </div>

      <div className="space-y-2">
        <h1 className="font-display text-[clamp(2rem,3.6vw,2.8rem)] leading-[1] text-paper">{heading}</h1>
        {subheading ? <p className="text-[13px] text-mist-400">{subheading}</p> : null}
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
        <section className="panel space-y-5 p-6 sm:p-7">
          <div className="space-y-2">
            <h2 className="font-display text-[22px] leading-none text-paper">Not in the catalogue</h2>
            <p className="max-w-xl text-[13px] leading-6 text-mist-400">
              HypeStream only plays titles it is licensed to stream, so {heading} is not playable here.
              It is available from the services below.
            </p>
          </div>

          {play.providers &&
          play.providers.flatrate.length +
            play.providers.free.length +
            play.providers.rent.length +
            play.providers.buy.length >
            0 ? (
            <ProviderList providers={play.providers} />
          ) : (
            <p className="text-[13px] text-mist-500">
              No streaming provider is listed for {play.region}. Availability differs by country.
            </p>
          )}

          <div className="flex flex-wrap items-center gap-3">
            {play.providers?.link ? (
              <a
                href={play.providers.link}
                target="_blank"
                rel="noopener noreferrer"
                className="btn-ghost !px-4 !py-2 !text-[13px]"
              >
                All options on TMDB
                <Icon name="arrow-right" className="h-3.5 w-3.5" />
              </a>
            ) : null}
            <span className="text-[11px] text-mist-600">
              Playing here requires a licensed source for this title.
            </span>
          </div>
        </section>
      )}

      <div className={`flex flex-wrap items-center gap-2 ${sources.length ? '' : 'hidden'}`}>
        <span className="mr-1 text-xs text-mist-600">Source</span>
        {sources.map((item, i) => (
          <button
            key={item.sourceId}
            type="button"
            onClick={() => {
              setFatal(null);
              setIndex(i);
            }}
            aria-pressed={i === index}
            className={i === index ? 'chip-on !text-xs' : 'chip-off !text-xs'}
          >
            {item.label}
          </button>
        ))}
        {fatal ? (
          <span className="text-[11px] text-danger">
            {fatal.index === index ? `Playback error: ${fatal.reason}` : `Switched source after ${fatal.reason}`}
          </span>
        ) : null}
      </div>

      {season !== null && episode !== null ? (
        <div className="flex flex-wrap items-center gap-3 border-t border-paper/10 pt-6">
          {previous ? (
            <Link
              to={href(`/watch/tv/${id}?season=${season}&episode=${previous.number}`)}
              className="btn-ghost !px-4 !py-2 !text-[13px]"
            >
              <Icon name="arrow-left" className="h-3.5 w-3.5" />
              E{previous.number} {previous.name}
            </Link>
          ) : null}
          {next ? (
            <Link
              to={href(`/watch/tv/${id}?season=${season}&episode=${next.number}`)}
              className="btn-primary !px-4 !py-2 !text-[13px]"
            >
              Next: E{next.number} {next.name}
              <Icon name="arrow-right" className="h-3.5 w-3.5" />
            </Link>
          ) : (
            <Link to={href(`/title/tv/${id}`)} className="btn-ghost !px-4 !py-2 !text-[13px]">
              End of season, back to episodes
            </Link>
          )}
        </div>
      ) : null}

      <div className={`grid gap-4 ${source ? 'sm:grid-cols-2' : ''}`}>
        {source ? (
          <section className="panel space-y-3 p-5">
            <h2 className="text-[13px] font-medium text-paper">Playback handoff</h2>
            <dl className="space-y-1.5 text-xs">
              {[
                ['Engine', source.playbackType],
                ['Signed header', source.signHeaderKey],
                ['Cookie', `${source.signCookie.slice(0, 16)}…`],
                ['Gate', play.gate.limited ? 'limited' : 'open']
              ].map(([label, value]) => (
                <div key={label} className="flex justify-between gap-4">
                  <dt className="text-mist-600">{label}</dt>
                  <dd className="truncate font-mono text-[11px] text-paper/80">{value}</dd>
                </div>
              ))}
            </dl>
          </section>
        ) : null}

        <section className="panel space-y-3 p-5">
          <h2 className="text-[13px] font-medium text-paper">Runtime probe</h2>
          <dl className="space-y-1.5 text-xs">
            {[
              ['MSE', caps?.mse],
              ['HLS native', caps?.hlsNative],
              ['DASH H.264', caps?.dashH264],
              ['DASH H.265', caps?.dashH265],
              ['DASH AV1', caps?.dashAV1],
              ['H.264 smooth', caps?.h264.smooth]
            ].map(([label, value]) => (
              <div key={String(label)} className="flex justify-between gap-4">
                <dt className="text-mist-600">{String(label)}</dt>
                <dd className={value ? 'text-ok' : 'text-mist-500'}>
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
