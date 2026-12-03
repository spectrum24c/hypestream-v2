import { useEffect, useState } from 'react';
import { api } from '../api/endpoints';
import type { Card } from '../api/types';
import MediaCard from '../components/MediaCard';
import Spinner from '../components/Spinner';

export default function Search() {
  const [query, setQuery] = useState('');
  const [items, setItems] = useState<Card[]>([]);
  const [loading, setLoading] = useState(false);
  const [touched, setTouched] = useState(false);

  useEffect(() => {
    const trimmed = query.trim();
    if (!trimmed) {
      setItems([]);
      setLoading(false);
      return;
    }
    const controller = new AbortController();
    setLoading(true);
    const timer = window.setTimeout(() => {
      api
        .search(trimmed, 1, controller.signal)
        .then((res) => {
          setItems(res.items);
          setTouched(true);
        })
        .catch((err) => {
          if (err.name !== 'AbortError') setItems([]);
        })
        .finally(() => setLoading(false));
    }, 260);
    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [query]);

  return (
    <div className="mx-auto max-w-7xl space-y-9 px-5 py-10 sm:px-8">
      <div className="max-w-2xl space-y-4">
        <h1 className="font-display text-[clamp(2.2rem,4vw,3rem)] leading-none text-paper">Search</h1>
        {/* A ruled line reads as a box office / ticket counter rather than another rounded input. */}
        <div className="border-b border-paper/20 transition-colors focus-within:border-lamp-500">
          <input
            autoFocus
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Films, series, people"
            aria-label="Search films, series and people"
            className="w-full bg-transparent pb-3 text-lg text-paper outline-none placeholder:text-mist-600 focus-visible:outline-none"
          />
        </div>
        <p className="text-[13px] text-mist-600">
          {query.trim() ? (loading ? 'Searching…' : `${items.length} result${items.length === 1 ? '' : 's'}`) : 'Start typing a title.'}
        </p>
      </div>

      {loading && !items.length ? (
        <Spinner label="Searching" />
      ) : items.length ? (
        <div className="grid grid-cols-3 gap-x-3.5 gap-y-6 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-8">
          {items.map((item) => (
            <MediaCard key={`${item.type}-${item.id}`} item={item} />
          ))}
        </div>
      ) : touched && query.trim() && !loading ? (
        <p className="text-sm text-mist-500">Nothing matched that. Try a shorter title.</p>
      ) : null}
    </div>
  );
}
