import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api/endpoints';
import type { HomeResponse } from '../api/types';
import Rail from '../components/Rail';
import Spinner from '../components/Spinner';
import { useHref } from '../i18n/useHref';

export default function Home() {
  const href = useHref();
  const [data, setData] = useState<HomeResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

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

      <div className="space-y-9">
        {data.rails.map((rail) => (
          <Rail key={rail.id} rail={rail} />
        ))}
      </div>
    </div>
  );
}
