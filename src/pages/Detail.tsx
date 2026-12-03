import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '../api/endpoints';
import type { MediaType, SubjectDetail } from '../api/types';
import MediaCard from '../components/MediaCard';
import Spinner from '../components/Spinner';
import { useHref } from '../i18n/useHref';

export default function Detail() {
  const { type, id } = useParams();
  const href = useHref();
  const mediaType: MediaType = type === 'tv' ? 'tv' : 'movie';
  const [detail, setDetail] = useState<SubjectDetail | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!id) return;
    const controller = new AbortController();
    setDetail(null);
    setError(null);
    api
      .subject(mediaType, id, controller.signal)
      .then(setDetail)
      .catch((err) => {
        if (err.name !== 'AbortError') setError(err.message);
      });
    return () => controller.abort();
  }, [mediaType, id]);

  if (error) return <p className="px-5 py-10 text-sm text-hype-400 sm:px-8">{error}</p>;
  if (!detail) return <Spinner label="Loading title" />;

  return (
    <div className="pb-16">
      <div className="relative">
        <div className="h-[46vh] min-h-[300px] w-full overflow-hidden">
          {detail.backdrop ? (
            <img src={detail.backdrop} alt="" className="h-full w-full object-cover opacity-70" />
          ) : (
            <div className="h-full w-full bg-ink-800" />
          )}
          <div className="absolute inset-0 scrim-b" />
        </div>
      </div>

      <div className="mx-auto -mt-32 max-w-6xl px-5 sm:px-8">
        <div className="flex flex-col gap-6 sm:flex-row">
          {detail.poster ? (
            <img
              src={detail.poster}
              alt={detail.title}
              className="h-[270px] w-[180px] shrink-0 rounded-2xl object-cover ring-1 ring-white/10"
            />
          ) : null}

          <div className="space-y-4">
            <div className="space-y-1">
              <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">{detail.title}</h1>
              <p className="text-xs uppercase tracking-widest text-white/40">
                {detail.type === 'tv' ? 'Series' : 'Film'}
                {detail.year ? ` · ${detail.year}` : ''}
                {detail.runtime ? ` · ${detail.runtime} min` : ''}
                {detail.rating ? ` · ${detail.rating.toFixed(1)}` : ''}
              </p>
            </div>

            {detail.tagline ? <p className="text-sm italic text-white/50">{detail.tagline}</p> : null}
            <p className="max-w-2xl text-sm leading-relaxed text-white/70">{detail.overview}</p>

            <div className="flex flex-wrap gap-2">
              {detail.genres.map((genre) => (
                <span key={genre} className="rounded-full bg-white/5 px-3 py-1 text-[11px] text-white/60">
                  {genre}
                </span>
              ))}
            </div>

            <div className="flex gap-2 pt-1">
              <Link to={href(`/watch/${detail.type}/${detail.id}`)} className="btn-primary">
                Play
              </Link>
              <button type="button" className="btn-ghost">
                Add to list
              </button>
            </div>
          </div>
        </div>

        {detail.seasons.length ? (
          <section className="mt-10 space-y-3">
            <h2 className="text-lg font-semibold tracking-tight">Seasons</h2>
            <div className="flex flex-wrap gap-2">
              {detail.seasons.map((season) => (
                <span key={season.number} className="rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-xs text-white/70">
                  {season.name} · {season.episodes} eps
                </span>
              ))}
            </div>
          </section>
        ) : null}

        {detail.cast.length ? (
          <section className="mt-10 space-y-3">
            <h2 className="text-lg font-semibold tracking-tight">Cast</h2>
            <div className="no-scrollbar flex gap-3 overflow-x-auto pb-2">
              {detail.cast.map((member) => (
                <div key={member.id} className="w-[110px] shrink-0 space-y-2">
                  <div className="aspect-square overflow-hidden rounded-full bg-ink-800 ring-1 ring-white/10">
                    {member.photo ? (
                      <img src={member.photo} alt={member.name} className="h-full w-full object-cover" />
                    ) : null}
                  </div>
                  <div>
                    <p className="truncate text-xs font-medium text-white/80">{member.name}</p>
                    {member.role ? <p className="truncate text-[10px] text-white/40">{member.role}</p> : null}
                  </div>
                </div>
              ))}
            </div>
          </section>
        ) : null}

        {detail.similar.length ? (
          <section className="mt-10 space-y-3">
            <h2 className="text-lg font-semibold tracking-tight">More like this</h2>
            <div className="no-scrollbar flex gap-3 overflow-x-auto pb-2">
              {detail.similar.map((item) => (
                <div key={`${item.type}-${item.id}`} className="w-[140px] shrink-0">
                  <MediaCard item={item} />
                </div>
              ))}
            </div>
          </section>
        ) : null}
      </div>
    </div>
  );
}
