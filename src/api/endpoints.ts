import { request } from './client';
import type {
  Flags,
  HomeResponse,
  MediaType,
  Paged,
  PersonDetail,
  PlayResponse,
  SeasonDetail,
  SessionResponse,
  SubjectDetail,
  Card
} from './types';

export const api = {
  session: (signal?: AbortSignal) => request<SessionResponse>('/session', { signal }),

  flags: (signal?: AbortSignal) => request<Flags>('/flags', { signal }),

  home: (signal?: AbortSignal) => request<HomeResponse>('/home', { signal }),

  search: (q: string, page = 1, signal?: AbortSignal) =>
    request<Paged<Card>>(`/search?q=${encodeURIComponent(q)}&page=${page}`, { signal }),

  genres: (type: MediaType, signal?: AbortSignal) =>
    request<{ genres: { id: number; name: string }[] }>(`/genres/${type}`, { signal }),

  browse: (type: MediaType, genre: string | null, page = 1, sort = 'popularity.desc', signal?: AbortSignal) =>
    request<Paged<Card>>(
      `/browse/${type}?page=${page}&sort=${encodeURIComponent(sort)}${genre ? `&genre=${encodeURIComponent(genre)}` : ''}`,
      { signal }
    ),

  subject: (type: MediaType, id: string, signal?: AbortSignal) =>
    request<SubjectDetail>(
      type === 'archive' ? `/archive/${id}` : `/subject/${type}/${id}`,
      { signal }
    ),

  archiveHome: (signal?: AbortSignal) =>
    request<{ rail: { id: string; title: string; items: Card[] } }>('/archive/home', { signal }),

  season: (id: string, season: number, signal?: AbortSignal) =>
    request<SeasonDetail>(`/subject/tv/${id}/season/${season}`, { signal }),

  person: (id: string, signal?: AbortSignal) => request<PersonDetail>(`/person/${id}`, { signal }),

  // Season and episode are part of the request: a series registers its sources
  // per episode, so playback must ask for the episode that was clicked.
  play: (type: MediaType, id: string, query: { season?: number | null; episode?: number | null } = {}, signal?: AbortSignal) => {
    const search = new URLSearchParams();
    if (type === 'tv' && query.season) search.set('season', String(query.season));
    if (type === 'tv' && query.episode) search.set('episode', String(query.episode));
    const suffix = search.toString();
    if (type === 'archive') return request<PlayResponse>(`/archive/${id}/play`, { signal });
    return request<PlayResponse>(`/subject/${type}/${id}/play${suffix ? `?${suffix}` : ''}`, { signal });
  }
};
