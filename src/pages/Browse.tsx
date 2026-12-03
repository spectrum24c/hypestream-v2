import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { api } from '../api/endpoints';
import type { Card, MediaType } from '../api/types';
import MediaCard from '../components/MediaCard';
import Spinner from '../components/Spinner';

export default function Browse() {
  const { type } = useParams();
  const mediaType: MediaType = type === 'tv' ? 'tv' : 'movie';
  const [genres, setGenres] = useState<{ id: number; name: string }[]>([]);
  const [genre, setGenre] = useState<string | null>(null);
  const [items, setItems] = useState<Card[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const controller = new AbortController();
    api
      .genres(mediaType, controller.signal)
      .then((res) => setGenres(res.genres))
      .catch(() => setGenres([]));
    return () => controller.abort();
  }, [mediaType]);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    api
      .browse(mediaType, genre, 1, controller.signal)
      .then((res) => setItems(res.items))
      .catch((err) => {
        if (err.name !== 'AbortError') setItems([]);
      })
      .finally(() => setLoading(false));
    return () => controller.abort();
  }, [mediaType, genre]);

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-5 py-8 sm:px-8">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-semibold tracking-tight">{mediaType === 'tv' ? 'Series' : 'Films'}</h1>
        <div className="no-scrollbar ml-auto flex max-w-full gap-2 overflow-x-auto">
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
      </div>

      {loading ? (
        <Spinner label="Filtering" />
      ) : (
        <div className="grid grid-cols-3 gap-3 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-8">
          {items.map((item) => (
            <div key={item.id} className="w-full">
              <MediaCard item={item} />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
