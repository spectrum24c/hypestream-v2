import { request } from './client';
import type {
  Flags,
  HomeResponse,
  MediaType,
  Paged,
  PlayResponse,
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

  browse: (type: MediaType, genre: string | null, page = 1, signal?: AbortSignal) =>
    request<Paged<Card>>(
      `/browse/${type}?page=${page}${genre ? `&genre=${encodeURIComponent(genre)}` : ''}`,
      { signal }
    ),

  subject: (type: MediaType, id: string, signal?: AbortSignal) =>
    request<SubjectDetail>(`/subject/${type}/${id}`, { signal }),

  play: (type: MediaType, id: string, signal?: AbortSignal) =>
    request<PlayResponse>(`/subject/${type}/${id}/play`, { signal })
};
