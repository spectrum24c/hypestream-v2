import { Link } from 'react-router-dom';
import type { Card } from '../api/types';
import { useHref } from '../i18n/useHref';

export default function MediaCard({ item }: { item: Card }) {
  const href = useHref();
  return (
    <Link to={href(`/title/${item.type}/${item.id}`)} className="group block w-full">
      <div className={item.type === 'archive' ? 'print aspect-[16/10]' : 'print aspect-[2/3]'}>
        {item.poster ? (
          <img
            src={item.poster}
            alt={item.title}
            loading="lazy"
            className="h-full w-full object-cover transition-opacity duration-300 group-hover:opacity-85"
          />
        ) : (
          <div className="flex h-full items-center justify-center px-3 text-center text-xs text-mist-500">
            {item.title}
          </div>
        )}
        <div className="pointer-events-none absolute inset-0 ring-1 ring-inset ring-transparent transition-colors duration-300 group-hover:ring-lamp-500/70" />
        {item.rating ? (
          <div className="absolute right-0 top-0 bg-ink-950/85 px-2 py-1 text-[11px] font-medium tabular-nums text-lamp-300">
            {item.rating.toFixed(1)}
          </div>
        ) : null}
      </div>
      <p className="mt-2.5 truncate text-[13.5px] font-medium text-paper/90 group-hover:text-paper">{item.title}</p>
      <p className="mt-0.5 text-xs text-mist-600">
        {item.type === 'archive' ? 'Public domain' : item.type === 'tv' ? 'Series' : 'Film'}
        {item.year ? (
          <>
            <span className="mx-1.5 text-mist-600/50">/</span>
            <span className="tabular-nums">{item.year}</span>
          </>
        ) : null}
      </p>
    </Link>
  );
}
