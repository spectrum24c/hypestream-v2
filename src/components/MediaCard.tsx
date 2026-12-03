import { Link } from 'react-router-dom';
import type { Card } from '../api/types';
import { useHref } from '../i18n/useHref';

export default function MediaCard({ item }: { item: Card }) {
  const href = useHref();
  return (
    <Link
      to={href(`/title/${item.type}/${item.id}`)}
      className="group relative block w-full"
    >
      <div className="relative aspect-[2/3] overflow-hidden rounded-2xl bg-ink-800 ring-1 ring-white/10 transition duration-300 group-hover:ring-hype-500/60">
        {item.poster ? (
          <img
            src={item.poster}
            alt={item.title}
            loading="lazy"
            className="h-full w-full object-cover transition duration-500 group-hover:scale-[1.04]"
          />
        ) : (
          <div className="flex h-full items-center justify-center px-3 text-center text-xs text-white/40">
            {item.title}
          </div>
        )}
        <div className="card-sheen" />
        {item.rating ? (
          <div className="absolute right-2 top-2 rounded-full bg-black/70 px-2 py-0.5 text-[11px] font-semibold text-hype-400 backdrop-blur">
            {item.rating.toFixed(1)}
          </div>
        ) : null}
      </div>
      <div className="mt-2 space-y-0.5">
        <p className="truncate text-sm font-medium text-white/90">{item.title}</p>
        <p className="text-[11px] uppercase tracking-wider text-white/40">
          {item.type === 'tv' ? 'Series' : 'Film'}
          {item.year ? ` · ${item.year}` : ''}
        </p>
      </div>
    </Link>
  );
}
