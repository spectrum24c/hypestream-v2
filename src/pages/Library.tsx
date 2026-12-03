import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import Icon from '../components/Icon';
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
    <div className="mx-auto max-w-7xl space-y-8 px-5 py-10 sm:px-8">
      <div className="flex items-end justify-between gap-4 border-b border-paper/10 pb-5">
        <h1 className="font-display text-[clamp(2.2rem,4vw,3rem)] leading-none text-paper">My list</h1>
        <span className="text-[13px] tabular-nums text-mist-500">{items.length} saved</span>
      </div>

      {!ready ? null : items.length ? (
        <div className="grid grid-cols-3 gap-x-3.5 gap-y-6 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-8">
          {items.map((entry) => (
            <div key={`${entry.type}-${entry.id}`} className="group relative">
              <Link to={href(`/title/${entry.type}/${entry.id}`)} className="block">
                <div className="print aspect-[2/3]">
                  {entry.poster ? (
                    <img src={entry.poster} alt={entry.title} loading="lazy" className="h-full w-full object-cover" />
                  ) : (
                    <div className="grid h-full place-items-center px-2 text-center text-xs text-mist-500">{entry.title}</div>
                  )}
                  <div className="pointer-events-none absolute inset-0 ring-1 ring-inset ring-transparent transition-colors group-hover:ring-lamp-500/70" />
                </div>
                <p className="mt-2.5 truncate text-[13.5px] font-medium text-paper/90 group-hover:text-paper">{entry.title}</p>
                <p className="mt-0.5 text-xs text-mist-600">
                  {entry.type === 'tv' ? 'Series' : 'Film'}
                  {entry.year ? (
                    <>
                      <span className="mx-1.5 text-mist-600/50">/</span>
                      <span className="tabular-nums">{entry.year}</span>
                    </>
                  ) : null}
                </p>
              </Link>
              <button
                type="button"
                onClick={() => remove(entry)}
                aria-label={`Remove ${entry.title} from my list`}
                className="absolute right-1.5 top-1.5 grid h-7 w-7 place-items-center rounded-full bg-ink-950/85 text-paper/70 transition-colors hover:bg-lamp-500 hover:text-ink-950 focus-visible:bg-lamp-500 focus-visible:text-ink-950"
              >
                <Icon name="close" className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
        </div>
      ) : (
        <div className="max-w-md space-y-4 py-8">
          <p className="font-display text-[24px] leading-tight text-paper">Nothing saved yet.</p>
          <p className="text-sm leading-6 text-mist-400">
            Open a title and choose Add to list to keep it here. Everything stays on this device.
          </p>
          <div className="flex flex-wrap gap-3 pt-1">
            <Link to={href('/browse/movie')} className="btn-ghost">
              Browse films
            </Link>
            <Link to={href('/browse/tv')} className="btn-quiet">
              Browse series
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
