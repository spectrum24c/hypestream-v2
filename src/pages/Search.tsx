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
    <div className="mx-auto max-w-7xl space-y-6 px-5 py-8 sm:px-8">
      <div className="space-y-3">
        <h1 className="text-2xl font-semibold tracking-tight">Search</h1>
        <input
          autoFocus
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Films, series, people"
          className="w-full max-w-xl rounded-2xl border border-white/10 bg-white/5 px-4 py-3 text-sm outline-none placeholder:text-white/30 focus:border-hype-500/60"
        />
      </div>

      {loading ? (
        <Spinner label="Searching" />
      ) : items.length ? (
        <div className="grid grid-cols-3 gap-3 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-8">
          {items.map((item) => (
            <MediaCard key={`${item.type}-${item.id}`} item={item} />
          ))}
        </div>
      ) : touched && query.trim() ? (
        <p className="text-sm text-white/40">Nothing matched that. Try a shorter title.</p>
      ) : null}
    </div>
  );
}
