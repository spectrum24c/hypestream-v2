export type MediaType = 'movie' | 'tv' | 'archive';

export interface Card {
  id: string;
  type: MediaType;
  title: string;
  overview: string;
  year: string | null;
  rating: number | null;
  poster: string | null;
  backdrop: string | null;
}

export interface Rail {
  id: string;
  title: string;
  items: Card[];
}

export interface HomeResponse {
  rails: Rail[];
}

export interface Paged<T> {
  items: T[];
  page: number;
  totalPages: number;
}

export interface CastMember {
  id: string;
  name: string;
  role: string | null;
  photo: string | null;
}

export interface Season {
  number: number;
  name: string;
  episodes: number;
}

export interface SubjectDetail extends Card {
  tagline: string | null;
  runtime: number | null;
  genres: string[];
  seasons: Season[];
  cast: CastMember[];
  similar: Card[];
}

export interface Episode {
  number: number;
  name: string;
  overview: string;
  runtime: number | null;
  airDate: string | null;
  rating: number | null;
  still: string | null;
}

export interface SeasonDetail {
  season: number;
  name: string;
  overview: string;
  poster: string | null;
  episodes: Episode[];
}

export interface PersonDetail {
  id: string;
  name: string;
  photo: string | null;
  biography: string;
  birthday: string | null;
  deathday: string | null;
  placeOfBirth: string | null;
  department: string | null;
  knownFor: Card[];
}

export interface PlaySource {
  sourceId: string;
  label: string;
  playbackType: 'hls' | 'dash' | 'mp4';
  format: string;
  resolutions: string;
  url: string;
  signHeaderKey: string;
  signCookie: string;
  protected: boolean;
}

export interface WatchProvider {
  name: string;
  logo: string | null;
}

/** Where-to-watch for a title HypeStream has no licence to stream. */
export interface WatchProviders {
  region: string;
  link: string | null;
  flatrate: WatchProvider[];
  free: WatchProvider[];
  rent: WatchProvider[];
  buy: WatchProvider[];
}

export interface PlayResponse {
  subjectId: string;
  playSessionId: string;
  available: boolean;
  region: string;
  gate: { limited: boolean; freeSeconds: number };
  sources: PlaySource[];
  providers: WatchProviders | null;
}

export interface SessionResponse {
  tier: 'anon' | 'member';
  subjectId: string;
  lang: string;
  playHeaderKey: string;
}

export interface Flags {
  rails: boolean;
  dash: boolean;
  shareUnlock: boolean;
  localeSwitch: boolean;
  signedPlayback: boolean;
}
