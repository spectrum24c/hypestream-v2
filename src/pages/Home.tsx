import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api/endpoints';
import type { HomeResponse } from '../api/types';
import Icon from '../components/Icon';
import Rail from '../components/Rail';
import Spinner from '../components/Spinner';
import { useHref } from '../i18n/useHref';
import { continueWatching, type ProgressEntry } from '../lib/library';

function ResumeCard({ entry, href }: { entry: ProgressEntry; href: (path: string) => string }) {
  const watched = entry.duration ? Math.min(entry.position / entry.duration, 1) : 0;
  const query = entry.season !== null && entry.episode !== null ? `?season=${entry.season}&episode=${entry.episode}` : '';
  const context =
    entry.type === 'tv' && entry.season !== null
      ? `S${entry.season} E${entry.episode ?? 1}`
      : entry.type === 'tv'
        ? 'Series'
        : 'Film';
  return (
    <Link to={href(`/watch/${entry.type}/${entry.id}${query}`)} className="group w-[236px] shrink-0 snap-start">
      <div className="print aspect-video">
        {entry.backdrop || entry.poster ? (
          <img
            src={(entry.backdrop ?? entry.poster) as string}
            alt={entry.title}
            loading="lazy"
            className="h-full w-full object-cover transition-opacity duration-300 group-hover:opacity-85"
          />
        ) : null}
        <div className="absolute inset-0 bg-ink-950/25 transition-colors group-hover:bg-ink-950/10" />
        <span className="absolute inset-0 grid place-items-center">
          <span className="grid h-11 w-11 place-items-center rounded-full bg-paper/90 text-ink-950 transition-colors group-hover:bg-lamp-400">
            <Icon name="play" className="ml-0.5 h-4 w-4" />
          </span>
        </span>
        <div className="pointer-events-none absolute inset-0 ring-1 ring-inset ring-transparent transition-colors group-hover:ring-lamp-500/70" />
        <div className="absolute inset-x-0 bottom-0 h-[3px] bg-ink-950/70">
          <div className="h-full bg-lamp-500" style={{ width: `${Math.round(watched * 100)}%` }} />
        </div>
      </div>
      <p className="mt-2.5 truncate text-[13.5px] font-medium text-paper/90 group-hover:text-paper">{entry.title}</p>
      <p className="mt-0.5 text-xs text-mist-600">
        {context}
        {entry.duration ? (
          <>
            <span className="mx-1.5 text-mist-600/50">/</span>
            <span className="tabular-nums">{Math.max(1, Math.round((entry.duration - entry.position) / 60))} min left</span>
          </>
        ) : null}
      </p>
    </Link>
  );
}

export default function Home() {
  const href = useHref();
  const [data, setData] = useState<HomeResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [resume, setResume] = useState<ProgressEntry[]>([]);

  useEffect(() => {
    setResume(continueWatching());
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    api
      .home(controller.signal)
      .then(setData)
      .catch((err) => {
        if (err.name !== 'AbortError') setError(err.message);
      });
    return () => controller.abort();
  }, []);

  if (error) return <p className="px-5 py-10 text-sm text-danger sm:px-8">{error}</p>;
  if (!data) return <Spinner label="Loading the catalogue" />;

  const hero = data.rails[0]?.items.find((item) => item.backdrop) ?? data.rails[0]?.items[0];

  return (
    <div className="space-y-12 pb-20">
      {hero ? (
        <section className="relative">
          <div className="relative h-[70vh] min-h-[430px] w-full overflow-hidden">
            {hero.backdrop ? (
              <img src={hero.backdrop} alt="" className="h-full w-full object-cover" />
            ) : (
              <div className="h-full w-full bg-ink-800" />
            )}
            <div className="absolute inset-0 scrim-b" />
            <div className="absolute inset-0 scrim-l" />
          </div>
          <div className="relative -mt-44 max-w-2xl animate-rise space-y-5 px-5 sm:px-8">
            <p className="text-[13px] text-mist-400">
              {hero.type === 'tv' ? 'Series' : 'Film'}
              {hero.year ? (
                <>
                  <span className="mx-1.5 text-mist-600/50">/</span>
                  <span className="tabular-nums">{hero.year}</span>
                </>
              ) : null}
              {hero.rating ? (
                <>
                  <span className="mx-1.5 text-mist-600/50">/</span>
                  <span className="tabular-nums text-lamp-300">{hero.rating.toFixed(1)}</span>
                </>
              ) : null}
            </p>
            <h1 className="font-display text-[clamp(2.9rem,7vw,5.2rem)] leading-[0.92] tracking-[-0.01em] text-paper">
              {hero.title}
            </h1>
            <p className="max-w-xl text-[15px] leading-7 text-paper/65 line-clamp-3">{hero.overview}</p>
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Link to={href(`/watch/${hero.type}/${hero.id}`)} className="btn-primary">
                <Icon name="play" className="h-4 w-4" />
                Play
              </Link>
              <Link to={href(`/title/${hero.type}/${hero.id}`)} className="btn-ghost">
                More info
              </Link>
            </div>
          </div>
        </section>
      ) : null}

      {resume.length ? (
        <section className="space-y-4">
          <div className="flex items-baseline gap-4 px-5 sm:px-8">
            <h2 className="font-display text-[23px] leading-none text-paper">Continue watching</h2>
            <span className="rail-rule" aria-hidden="true" />
            <Link to={href('/list')} className="text-xs text-mist-400 transition-colors hover:text-paper">
              My list
            </Link>
          </div>
          <div className="no-scrollbar flex snap-x gap-3.5 overflow-x-auto px-5 pb-2 sm:px-8">
            {resume.map((entry) => (
              <ResumeCard key={`${entry.type}-${entry.id}-${entry.season ?? '-'}-${entry.episode ?? '-'}`} entry={entry} href={href} />
            ))}
          </div>
        </section>
      ) : null}

      <div className="space-y-11">
        {data.rails.map((rail) => (
          <Rail key={rail.id} rail={rail} />
        ))}
      </div>
    </div>
  );
}
