import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '../api/endpoints';
import type { Flags, MediaType, PlayResponse } from '../api/types';
import HypePlayer from '../player/HypePlayer';
import Spinner from '../components/Spinner';
import { probeCapabilities, type Capabilities } from '../lib/capabilities';
import { useHref } from '../i18n/useHref';

export default function Watch() {
  const { type, id } = useParams();
  const href = useHref();
  const mediaType: MediaType = type === 'tv' ? 'tv' : 'movie';

  const [play, setPlay] = useState<PlayResponse | null>(null);
  const [flags, setFlags] = useState<Flags | null>(null);
  const [caps, setCaps] = useState<Capabilities | null>(null);
  const [index, setIndex] = useState(0);
  const [fatal, setFatal] = useState<string | null>(null);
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
    Promise.all([api.play(mediaType, id, controller.signal), api.flags(controller.signal)])
      .then(([playData, flagData]) => {
        setPlay(playData);
        setFlags(flagData);
      })
      .catch((err) => {
        if (err.name !== 'AbortError') setError(err.message);
      });
    return () => controller.abort();
  }, [mediaType, id]);

  const sources = useMemo(() => {
    if (!play) return [];
    return play.sources.filter((source) => source.playbackType !== 'dash' || flags?.dash !== false);
  }, [play, flags]);

  const source = sources[Math.min(index, Math.max(sources.length - 1, 0))];

  const handleFatal = useCallback((reason: string) => {
    setFatal(reason);
    setIndex((current) => current + 1);
  }, []);

  if (error) return <p className="px-5 py-10 text-sm text-hype-400 sm:px-8">{error}</p>;
  if (!play) return <Spinner label="Preparing playback" />;

  return (
    <div className="mx-auto max-w-5xl space-y-6 px-5 py-8 sm:px-8">
      <div className="flex items-center justify-between gap-4">
        <Link to={href(`/title/${mediaType}/${id}`)} className="text-sm text-white/50 hover:text-white">
          Back to title
        </Link>
        <p className="text-[11px] uppercase tracking-widest text-white/30">
          session {play.playSessionId.slice(0, 14)}
        </p>
      </div>

      {source ? (
        <HypePlayer source={source} onFatal={handleFatal} />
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
        {fatal ? <span className="text-[11px] text-hype-400">fallback after {fatal}</span> : null}
      </div>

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
