import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api/endpoints';
import type { HomeResponse } from '../api/types';
import Rail from '../components/Rail';
import Spinner from '../components/Spinner';
import { useHref } from '../i18n/useHref';
import { continueWatching, type ProgressEntry } from '../lib/library';

function ResumeCard({ entry, href }: { entry: ProgressEntry; href: (path: string) => string }) {
  const watched = entry.duration ? Math.min(entry.position / entry.duration, 1) : 0;
  const query = entry.season !== null && entry.episode !== null ? `?season=${entry.season}&episode=${entry.episode}` : '';
  return (
    <Link to={href(`/watch/${entry.type}/${entry.id}${query}`)} className="group w-[220px] shrink-0 snap-start">
      <div className="relative aspect-video overflow-hidden rounded-2xl bg-ink-800 ring-1 ring-white/10 transition group-hover:ring-hype-500/60">
        {entry.backdrop || entry.poster ? (
          <img
            src={(entry.backdrop ?? entry.poster) as string}
            alt={entry.title}
            loading="lazy"
            className="h-full w-full object-cover"
          />
        ) : null}
        <div className="absolute inset-0 grid place-items-center bg-black/40">
          <span className="grid h-10 w-10 place-items-center rounded-full bg-white/90 text-ink-950">▶</span>
        </div>
        <div className="absolute inset-x-0 bottom-0 h-1 bg-white/15">
          <div className="h-full bg-hype-500" style={{ width: `${Math.round(watched * 100)}%` }} />
        </div>
      </div>
      <p className="mt-2 truncate text-sm font-medium text-white/90">{entry.title}</p>
      <p className="text-[11px] uppercase tracking-wider text-white/40">
        {entry.type === 'tv' && entry.season !== null
          ? `S${entry.season} · E${entry.episode ?? 1}`
          : entry.type === 'tv'
            ? 'Series'
            : 'Film'}
        {entry.duration ? ` · ${Math.max(1, Math.round((entry.duration - entry.position) / 60))} min left` : ''}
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

  if (error) return <p className="px-5 py-10 text-sm text-hype-400 sm:px-8">{error}</p>;
  if (!data) return <Spinner label="Loading the catalogue" />;

  const hero = data.rails[0]?.items.find((item) => item.backdrop) ?? data.rails[0]?.items[0];

  return (
    <div className="space-y-10 pb-16">
      {hero ? (
        <section className="relative">
          <div className="relative h-[62vh] min-h-[380px] w-full overflow-hidden">
            {hero.backdrop ? (
              <img src={hero.backdrop} alt="" className="h-full w-full object-cover" />
            ) : (
              <div className="h-full w-full bg-ink-800" />
            )}
            <div className="absolute inset-0 scrim-b" />
            <div className="absolute inset-0 scrim-l" />
          </div>
          <div className="relative -mt-40 max-w-2xl space-y-4 px-5 sm:px-8">
            <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-hype-400">
              {hero.type === 'tv' ? 'Series' : 'Film'}
              {hero.year ? ` · ${hero.year}` : ''}
            </p>
            <h1 className="text-4xl font-semibold tracking-tight sm:text-5xl">{hero.title}</h1>
            <p className="max-w-xl text-sm leading-relaxed text-white/60 line-clamp-3">{hero.overview}</p>
            <div className="flex gap-2 pt-1">
              <Link to={href(`/watch/${hero.type}/${hero.id}`)} className="btn-primary">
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
        <section className="space-y-3">
          <div className="flex items-baseline justify-between px-5 sm:px-8">
            <h2 className="text-lg font-semibold tracking-tight text-white/90">Continue watching</h2>
            <Link to={href('/list')} className="text-[11px] uppercase tracking-widest text-white/30 hover:text-white/60">
              My list
            </Link>
          </div>
          <div className="no-scrollbar flex snap-x gap-3 overflow-x-auto px-5 pb-2 sm:px-8">
            {resume.map((entry) => (
              <ResumeCard key={`${entry.type}-${entry.id}-${entry.season ?? '-'}-${entry.episode ?? '-'}`} entry={entry} href={href} />
            ))}
          </div>
        </section>
      ) : null}

      <div className="space-y-9">
        {data.rails.map((rail) => (
          <Rail key={rail.id} rail={rail} />
        ))}
      </div>
    </div>
  );
}
