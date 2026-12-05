import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { api } from '../api/endpoints';
import type { Flags, MediaType, PlayResponse, SeasonDetail, SubjectDetail, WatchProvider, WatchProviders } from '../api/types';
import HypePlayer from '../player/HypePlayer';
import Icon from '../components/Icon';
import Spinner from '../components/Spinner';
import { probeCapabilities, type Capabilities } from '../lib/capabilities';
import { useHref } from '../i18n/useHref';
import { findProgress, saveProgress } from '../lib/library';

function uniqueByName(list: WatchProvider[]) {
  const seen = new Set<string>();
  return list.filter((provider) => {
    if (seen.has(provider.name)) return false;
    seen.add(provider.name);
    return true;
  });
}

/**
 * Rent and buy list the same shops more often than not, and the choice between
 * them is not a choice of service. When they largely overlap, say it once.
 */
function providerRows(providers: WatchProviders) {
  const rows: { label: string; list: WatchProvider[] }[] = [];
  const { flatrate, free, rent, buy } = providers;

  if (flatrate.length) rows.push({ label: 'Included with', list: flatrate });
  if (free.length) rows.push({ label: 'Free', list: free });

  const overlap = rent.filter((provider) => buy.some((other) => other.name === provider.name)).length;
  const mostlyTheSame = rent.length > 0 && buy.length > 0 && overlap / Math.max(rent.length, buy.length) >= 0.5;

  if (mostlyTheSame) {
    rows.push({ label: 'Rent or buy', list: uniqueByName([...rent, ...buy]) });
  } else {
    if (rent.length) rows.push({ label: 'Rent', list: rent });
    if (buy.length) rows.push({ label: 'Buy', list: buy });
  }

  return rows;
}

function ProviderList({ providers }: { providers: WatchProviders }) {
  return (
    <div className="space-y-3">
      {providerRows(providers).map(({ label, list }) => (
        <div key={label} className="space-y-2">
          <p className="text-xs text-mist-500">{label}</p>
          <div className="flex flex-wrap gap-1.5">
            {list.map((provider) => (
              <a
                key={`${label}-${provider.name}`}
                href={providers.link ?? undefined}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 rounded-full border border-paper/15 px-2.5 py-1.5 text-xs text-paper/85 transition-colors hover:border-lamp-500/60 hover:text-paper"
              >
                {provider.logo ? (
                  <img src={provider.logo} alt="" loading="lazy" className="h-4 w-4 rounded-[3px]" />
                ) : null}
                {provider.name}
              </a>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between gap-4 border-t border-paper/10 py-2 first:border-t-0 first:pt-0">
      <dt className="text-xs text-mist-600">{label}</dt>
      <dd className="truncate font-mono text-[11px] text-paper/80">{value}</dd>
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
  const kind = subject?.type === 'tv' ? 'Series' : subject?.type === 'archive' ? 'Public domain' : 'Film';
  const episodeLine =
    season !== null && episode !== null
      ? `Season ${season}, episode ${episode}${current ? `: ${current.name}` : ''}`
      : null;
  const meta = [
    kind,
    subject?.year,
    subject?.runtime ? `${subject.runtime} min` : null,
    subject?.rating ? subject.rating.toFixed(1) : null
  ].filter(Boolean) as string[];

  const providerTotal = play.providers
    ? play.providers.flatrate.length + play.providers.free.length + play.providers.rent.length + play.providers.buy.length
    : 0;

  return (
    <div className="mx-auto max-w-7xl px-5 py-8 sm:px-8">
      <Link
        to={href(`/title/${mediaType}/${id}`)}
        className="inline-flex items-center gap-2 text-sm text-mist-400 transition-colors hover:text-paper"
      >
        <Icon name="arrow-left" className="h-4 w-4" />
        Back to title
      </Link>

      <div className="mt-6 grid items-start gap-9 lg:grid-cols-[minmax(0,1fr)_352px] lg:gap-10">
        <div className="min-w-0 space-y-6">
          <header className="space-y-2.5">
            <h1 className="font-display text-[clamp(2rem,3.4vw,2.9rem)] leading-[1] text-paper">{heading}</h1>
            <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] text-mist-400">
              {meta.map((item, i) => (
                <span key={item} className="flex items-center gap-2">
                  {i > 0 ? <span className="text-mist-600/50">/</span> : null}
                  <span className="tabular-nums">{item}</span>
                </span>
              ))}
            </p>
            {episodeLine ? <p className="text-[13px] text-mist-500">{episodeLine}</p> : null}
          </header>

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
            <section className="relative overflow-hidden rounded-print bg-ink-900 ring-1 ring-inset ring-paper/10">
              {subject?.backdrop ? (
                <img src={subject.backdrop} alt="" className="aspect-video w-full object-cover opacity-45" />
              ) : (
                <div className="aspect-video w-full bg-ink-800" />
              )}
              <div className="absolute inset-0 scrim-b" />
              <div className="absolute inset-x-0 bottom-0 space-y-2 p-6 sm:p-8">
                <h2 className="font-display text-[clamp(1.5rem,2.2vw,1.9rem)] leading-none text-paper">
                  Not in the catalogue
                </h2>
                <p className="max-w-md text-[13px] leading-6 text-mist-400">
                  HypeStream only plays titles it is licensed to stream. See where this one is streaming.
                </p>
              </div>
            </section>
          )}

          {source && sources.length > 1 ? (
            <p className="text-xs text-mist-600">
              Source <span className="ml-1 text-paper/80">{source.label}</span>
            </p>
          ) : null}

          {fatal ? (
            <p className="text-xs text-danger">
              {fatal.index === index ? `Playback error: ${fatal.reason}` : `Switched source after ${fatal.reason}`}
            </p>
          ) : null}

          {season !== null && episode !== null ? (
            <div className="flex flex-wrap items-center gap-3 border-t border-paper/10 pt-6">
              {previous ? (
                <Link
                  to={href(`/watch/tv/${id}?season=${season}&episode=${previous.number}`)}
                  className="btn-ghost btn-sm"
                >
                  <Icon name="arrow-left" className="h-3.5 w-3.5" />
                  E{previous.number} {previous.name}
                </Link>
              ) : null}
              {next ? (
                <Link
                  to={href(`/watch/tv/${id}?season=${season}&episode=${next.number}`)}
                  className="btn-primary btn-sm"
                >
                  Next: E{next.number} {next.name}
                  <Icon name="arrow-right" className="h-3.5 w-3.5" />
                </Link>
              ) : (
                <Link to={href(`/title/tv/${id}`)} className="btn-ghost btn-sm">
                  End of season, back to episodes
                </Link>
              )}
            </div>
          ) : null}
        </div>

        <aside className="space-y-4 lg:sticky lg:top-24">
          {source ? (
            <section className="panel space-y-3 p-5">
              <div className="flex items-baseline justify-between gap-3">
                <h2 className="font-display text-[20px] leading-none text-paper">Sources</h2>
                <span className="text-xs tabular-nums text-mist-600">{sources.length}</span>
              </div>
              <div className="space-y-0.5">
                {sources.map((item, i) => (
                  <button
                    key={item.sourceId}
                    type="button"
                    onClick={() => {
                      setFatal(null);
                      setIndex(i);
                    }}
                    aria-pressed={i === index}
                    className="flex w-full items-center justify-between gap-3 border-t border-paper/10 py-2 text-left transition-colors first:border-t-0 first:pt-0 hover:text-paper"
                  >
                    <span className="min-w-0">
                      <span className={`block truncate text-[13px] ${i === index ? 'text-paper' : 'text-mist-400'}`}>
                        {item.label}
                      </span>
                      <span className="block truncate text-xs tabular-nums text-mist-600">
                        {item.playbackType} / {item.resolutions}
                      </span>
                    </span>
                    {i === index ? <span className="shrink-0 text-xs text-lamp-300">Playing</span> : null}
                  </button>
                ))}
              </div>
            </section>
          ) : (
            <section className="panel space-y-4 p-5">
              <div className="flex items-baseline justify-between gap-3">
                <h2 className="font-display text-[20px] leading-none text-paper">Where to watch</h2>
                <span className="text-xs text-mist-500" aria-label={`Region ${play.region}`}>
                  {play.region}
                </span>
              </div>

              {play.providers && providerTotal > 0 ? (
                <ProviderList providers={play.providers} />
              ) : (
                <p className="text-[13px] leading-6 text-mist-500">
                  No streaming provider is listed for {play.region}. Availability differs by country.
                </p>
              )}

              {play.providers?.link ? (
                <a
                  href={play.providers.link}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn-ghost btn-sm w-full"
                >
                  All options on TMDB
                  <Icon name="arrow-right" className="h-3.5 w-3.5" />
                </a>
              ) : null}
            </section>
          )}

          <details className="group panel px-5 py-4">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-3 text-[13px] text-mist-400 transition-colors hover:text-paper">
              Technical details
              <Icon name="chevron-down" className="h-4 w-4 transition-transform group-open:rotate-180" />
            </summary>
            <div className="mt-4 space-y-4 border-t border-paper/10 pt-4">
              {source ? (
                <dl>
                  <Row label="Engine" value={source.playbackType} />
                  <Row label="Signed header" value={source.signHeaderKey} />
                  <Row label="Cookie" value={`${source.signCookie.slice(0, 16)}…`} />
                  <Row label="Gate" value={play.gate.limited ? 'limited' : 'open'} />
                </dl>
              ) : null}
              <dl>
                {[
                  ['MSE', caps?.mse],
                  ['HLS native', caps?.hlsNative],
                  ['DASH H.264', caps?.dashH264],
                  ['DASH H.265', caps?.dashH265],
                  ['DASH AV1', caps?.dashAV1],
                  ['H.264 smooth', caps?.h264.smooth]
                ].map(([label, value]) => (
                  <Row
                    key={String(label)}
                    label={String(label)}
                    value={value === null || value === undefined ? 'unknown' : value ? 'yes' : 'no'}
                  />
                ))}
              </dl>
            </div>
          </details>
        </aside>
      </div>
    </div>
  );
}
