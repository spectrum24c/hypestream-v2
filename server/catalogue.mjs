import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * The playable catalogue. The player must never show one film behind another
 * film's card, so playback is driven by this registry instead of a fixed demo
 * stream: a title plays when it has an entry, and every other title is handed to
 * where-to-watch. Only sources HypeStream is allowed to stream belong here.
 */

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const FILE = path.join(root, 'data', 'sources.json');

let registry = { region: '', titles: [] };

try {
  const parsed = JSON.parse(fs.readFileSync(FILE, 'utf8'));
  registry = {
    region: typeof parsed.region === 'string' ? parsed.region : '',
    titles: Array.isArray(parsed.titles) ? parsed.titles : []
  };
} catch (err) {
  // A missing registry is a valid deployment: nothing is playable and every
  // title falls back to where-to-watch.
  if (err.code !== 'ENOENT') console.warn(`[catalogue] ${FILE}: ${err.message}`);
}

/** Region used for provider availability. Overridable per deployment. */
export function watchRegion() {
  return process.env.WATCH_REGION || registry.region || 'US';
}

function isPlayable(entry) {
  if (!entry || typeof entry !== 'object') return false;
  if (entry.type !== 'movie' && entry.type !== 'tv') return false;
  if (entry.id === undefined || entry.id === null) return false;
  if (!Array.isArray(entry.sources) || !entry.sources.length) return false;
  return entry.sources.some((s) => typeof s?.upstream === 'string' && /^https?:\/\//i.test(s.upstream));
}

// A series entry may cover one episode, a whole season, or the entire show.
function specificity(entry) {
  return (entry.season === undefined ? 0 : 2) + (entry.episode === undefined ? 0 : 1);
}

export function sourcesFor(type, id, season = null, episode = null) {
  const matches = registry.titles
    .filter((entry) => isPlayable(entry) && entry.type === type && String(entry.id) === String(id))
    .filter((entry) => {
      if (type !== 'tv') return true;
      if (entry.season !== undefined && Number(entry.season) !== season) return false;
      if (entry.episode !== undefined && Number(entry.episode) !== episode) return false;
      return true;
    })
    .sort((a, b) => specificity(b) - specificity(a));

  if (!matches.length) return [];
  return matches[0].sources.filter((s) => typeof s?.upstream === 'string' && /^https?:\/\//i.test(s.upstream));
}

export function catalogueSize() {
  return registry.titles.filter(isPlayable).length;
}
