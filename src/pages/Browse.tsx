import { useEffect, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import { api } from '../api/endpoints';
import type { Card, MediaType } from '../api/types';
import MediaCard from '../components/MediaCard';
import Spinner from '../components/Spinner';

const SORTS = [
  { value: 'popular', label: 'Popular' },
  { value: 'top', label: 'Top rated' },
  { value: 'newest', label: 'Newest' },
  { value: 'voted', label: 'Most voted' }
] as const;

type SortKey = (typeof SORTS)[number]['value'];

// The choice is stored as one semantic key and translated per media type: TMDB
// names the date field differently and rejects the other type's field, so the
// dropdown cannot carry a raw sort value between Films and Series.
function sortValue(key: SortKey, type: MediaType): string {
  switch (key) {
    case 'top':
      return 'vote_average.desc';
    case 'newest':
      return type === 'tv' ? 'first_air_date.desc' : 'primary_release_date.desc';
    case 'voted':
      return 'vote_count.desc';
    default:
      return 'popularity.desc';
  }
}

export default function Browse() {
  const { type } = useParams();
  const mediaType: MediaType = type === 'tv' ? 'tv' : 'movie';
  const [genres, setGenres] = useState<{ id: number; name: string }[]>([]);
  const [genre, setGenre] = useState<string | null>(null);
  const [sort, setSort] = useState<SortKey>('popular');
  const [items, setItems] = useState<Card[]>([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Every filter change invalidates in-flight responses, including "load more".
  const generation = useRef(0);

  useEffect(() => {
    setGenres([]);
    setGenre(null);
    const controller = new AbortController();
    api
      .genres(mediaType, controller.signal)
      .then((res) => setGenres(res.genres))
      .catch(() => setGenres([]));
    return () => controller.abort();
  }, [mediaType]);

  // A filter change resets the grid; extra pages append to it.
  useEffect(() => {
    const current = ++generation.current;
    const controller = new AbortController();
    setLoading(true);
    setLoadingMore(false);
    setError(null);
    api
      .browse(mediaType, genre, 1, sortValue(sort, mediaType), controller.signal)
      .then((res) => {
        if (current !== generation.current) return;
        setItems(res.items);
        setPage(res.page);
        setTotalPages(res.totalPages);
      })
      .catch((err) => {
        if (current !== generation.current || err.name === 'AbortError') return;
        setItems([]);
        setError(err.message);
      })
      .finally(() => {
        if (current === generation.current) setLoading(false);
      });
    return () => controller.abort();
  }, [mediaType, genre, sort]);

  const loadMore = () => {
    const current = generation.current;
    const nextPage = page + 1;
    setLoadingMore(true);
    api
      .browse(mediaType, genre, nextPage, sortValue(sort, mediaType))
      .then((res) => {
        if (current !== generation.current) return;
        setItems((existing) => {
          const seen = new Set(existing.map((item) => `${item.type}-${item.id}`));
          return [...existing, ...res.items.filter((item) => !seen.has(`${item.type}-${item.id}`))];
        });
        setPage(res.page);
        setTotalPages(res.totalPages);
      })
      .catch((err) => {
        if (current === generation.current) setError(err.message);
      })
      .finally(() => {
        if (current === generation.current) setLoadingMore(false);
      });
  };

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-5 py-8 sm:px-8">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-semibold tracking-tight">{mediaType === 'tv' ? 'Series' : 'Films'}</h1>
        <label className="ml-auto flex items-center gap-2 text-xs text-white/40">
          Sort
          <select
            value={sort}
            onChange={(event) => setSort(event.target.value as SortKey)}
            className="rounded-full border border-white/10 bg-white/5 px-3 py-1.5 text-xs text-white/80 outline-none"
          >
            {SORTS.map((option) => (
              <option key={option.value} value={option.value} className="bg-ink-900">
                {option.label}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="no-scrollbar flex max-w-full gap-2 overflow-x-auto">
        <button
          type="button"
          onClick={() => setGenre(null)}
          className={`shrink-0 rounded-full px-3 py-1.5 text-xs transition ${
            genre === null ? 'bg-white text-ink-950' : 'bg-white/5 text-white/60 hover:text-white'
          }`}
        >
          All
        </button>
        {genres.map((g) => (
          <button
            key={g.id}
            type="button"
            onClick={() => setGenre(String(g.id))}
            className={`shrink-0 rounded-full px-3 py-1.5 text-xs transition ${
              genre === String(g.id) ? 'bg-white text-ink-950' : 'bg-white/5 text-white/60 hover:text-white'
            }`}
          >
            {g.name}
          </button>
        ))}
      </div>

      {loading ? (
        <Spinner label="Filtering" />
      ) : (
        <div className="space-y-6">
          <div className="grid grid-cols-3 gap-3 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-8">
            {items.map((item) => (
              <div key={`${item.type}-${item.id}`} className="w-full">
                <MediaCard item={item} />
              </div>
            ))}
          </div>

          {error ? <p className="text-sm text-hype-400">{error}</p> : null}

          {items.length && page < totalPages ? (
            <div className="flex justify-center">
              <button type="button" onClick={loadMore} disabled={loadingMore} className="btn-ghost disabled:opacity-50">
                {loadingMore ? 'Loading…' : `Load more (${page}/${totalPages})`}
              </button>
            </div>
          ) : null}

          {!items.length && !error ? <p className="text-sm text-white/40">Nothing in this filter.</p> : null}
        </div>
      )}
    </div>
  );
}
