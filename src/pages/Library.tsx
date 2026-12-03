import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { getLibrary, toggleLibrary, type LibraryEntry } from '../lib/library';
import { useHref } from '../i18n/useHref';

export default function Library() {
  const href = useHref();
  const [items, setItems] = useState<LibraryEntry[]>([]);
  const [ready, setReady] = useState(false);

  const refresh = useCallback(() => {
    setItems(getLibrary());
    setReady(true);
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const remove = (entry: LibraryEntry) => {
    toggleLibrary({ id: entry.id, type: entry.type, title: entry.title, poster: entry.poster, year: entry.year, rating: entry.rating });
    refresh();
  };

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-5 py-8 sm:px-8">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h1 className="text-2xl font-semibold tracking-tight">My list</h1>
        <span className="text-[11px] uppercase tracking-widest text-white/30">{items.length} saved</span>
      </div>

      {!ready ? null : items.length ? (
        <div className="grid grid-cols-3 gap-3 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-8">
          {items.map((entry) => (
            <div key={`${entry.type}-${entry.id}`} className="group relative">
              <Link to={href(`/title/${entry.type}/${entry.id}`)} className="block">
                <div className="relative aspect-[2/3] overflow-hidden rounded-2xl bg-ink-800 ring-1 ring-white/10 transition group-hover:ring-hype-500/60">
                  {entry.poster ? (
                    <img src={entry.poster} alt={entry.title} loading="lazy" className="h-full w-full object-cover" />
                  ) : (
                    <div className="grid h-full place-items-center px-2 text-center text-xs text-white/40">
                      {entry.title}
                    </div>
                  )}
                </div>
                <p className="mt-2 truncate text-sm font-medium text-white/90">{entry.title}</p>
                <p className="text-[11px] uppercase tracking-wider text-white/40">
                  {entry.type === 'tv' ? 'Series' : 'Film'}
                  {entry.year ? ` · ${entry.year}` : ''}
                </p>
              </Link>
              <button
                type="button"
                onClick={() => remove(entry)}
                aria-label={`Remove ${entry.title} from my list`}
                className="absolute right-1.5 top-1.5 grid h-7 w-7 place-items-center rounded-full bg-black/70 text-sm text-white/70 backdrop-blur hover:bg-hype-500 hover:text-white"
              >
                ×
              </button>
            </div>
          ))}
        </div>
      ) : (
        <p className="text-sm text-white/40">
          Nothing saved yet. Open a title and press <span className="text-white/70">Add to list</span>.
        </p>
      )}
    </div>
  );
}
