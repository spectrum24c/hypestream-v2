import type { MediaType } from '../api/types';

/**
 * Local library and playback memory. A watchlist and a resume point are
 * per-device state, so they live in localStorage rather than on the BFF: the
 * server never has to hold a viewer's private selections.
 */

const LIST_KEY = 'hs.list';
const PROGRESS_KEY = 'hs.progress';

export interface LibraryEntry {
  id: string;
  type: MediaType;
  title: string;
  poster: string | null;
  year: string | null;
  rating: number | null;
  addedAt: number;
}

export interface ProgressEntry {
  id: string;
  type: MediaType;
  title: string;
  poster: string | null;
  backdrop: string | null;
  season: number | null;
  episode: number | null;
  position: number;
  duration: number;
  updatedAt: number;
}

function read<T>(key: string): T[] {
  try {
    const raw = localStorage.getItem(key);
    const parsed = raw ? (JSON.parse(raw) as unknown) : null;
    return Array.isArray(parsed) ? (parsed as T[]) : [];
  } catch {
    return [];
  }
}

function write<T>(key: string, value: T[]) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* storage disabled */
  }
}

export function getLibrary(): LibraryEntry[] {
  return read<LibraryEntry>(LIST_KEY).sort((a, b) => b.addedAt - a.addedAt);
}

export function inLibrary(type: MediaType, id: string): boolean {
  return read<LibraryEntry>(LIST_KEY).some((entry) => entry.type === type && entry.id === id);
}

/** Returns the state after the toggle: true when the title is now saved. */
export function toggleLibrary(entry: Omit<LibraryEntry, 'addedAt'>): boolean {
  const entries = read<LibraryEntry>(LIST_KEY);
  const index = entries.findIndex((item) => item.type === entry.type && item.id === entry.id);
  if (index >= 0) {
    entries.splice(index, 1);
    write(LIST_KEY, entries);
    return false;
  }
  entries.push({ ...entry, addedAt: Date.now() });
  write(LIST_KEY, entries);
  return true;
}

export function getProgress(): ProgressEntry[] {
  return read<ProgressEntry>(PROGRESS_KEY).sort((a, b) => b.updatedAt - a.updatedAt);
}

/** One resume point per episode, so a series keeps its last watched episode. */
export function saveProgress(entry: Omit<ProgressEntry, 'updatedAt'>) {
  const entries = read<ProgressEntry>(PROGRESS_KEY).filter(
    (item) =>
      !(
        item.type === entry.type &&
        item.id === entry.id &&
        item.season === entry.season &&
        item.episode === entry.episode
      )
  );
  entries.push({ ...entry, updatedAt: Date.now() });
  // Keep the store small; the rail only ever shows the most recent entries.
  write(PROGRESS_KEY, entries.slice(-60));
}

export function findProgress(type: MediaType, id: string, season: number | null, episode: number | null) {
  return read<ProgressEntry>(PROGRESS_KEY).find(
    (item) => item.type === type && item.id === id && item.season === season && item.episode === episode
  );
}

/** Newest un-finished entry per title, for the "Continue watching" rail. */
export function continueWatching(limit = 10): ProgressEntry[] {
  const seen = new Set<string>();
  const out: ProgressEntry[] = [];
  for (const entry of getProgress()) {
    const key = `${entry.type}:${entry.id}`;
    if (seen.has(key)) continue;
    if (!entry.duration || entry.position < 20) continue;
    if (entry.position / entry.duration > 0.95) continue;
    seen.add(key);
    out.push(entry);
    if (out.length >= limit) break;
  }
  return out;
}
