import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { Readable } from 'node:stream';
import { fileURLToPath } from 'node:url';
import { sourcesFor, watchRegion } from './catalogue.mjs';
import {
  PLAY_HEADER_KEY,
  mintToken,
  readToken,
  playCookie,
  playCookieAccepted,
  signMediaUrl,
  verifyMediaUrl
} from './signing.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');

// Local development convenience. On a serverless host the variables come from
// the platform, and this file is simply absent.
const envFile = path.join(root, '.env');
if (fs.existsSync(envFile)) {
  for (const line of fs.readFileSync(envFile, 'utf8').split('\n')) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
}

const V2 = '/api/v2';
// TMDB v3 api key baked in as a fallback so the catalogue also works on hosts
// (e.g. Vercel) where no environment variable is configured. It is a public
// read-only key; set TMDB_API_KEY to override it.
const FALLBACK_TMDB_KEY = '2e9a87541f587145bd811002d0fb9252';
const TMDB_KEY = process.env.TMDB_API_KEY || FALLBACK_TMDB_KEY;

// The catalogue (titles) comes from TMDB. Playback comes from data/sources.json,
// so a title only plays when it has a licensed source of its own; everything
// else is handed to where-to-watch rather than a placeholder stream.
const IMG = 'https://image.tmdb.org/t/p';

// Sort fields each media type accepts on /discover. The date field is named
// differently per type; anything else falls back to popularity.
const SORT_FIELDS = {
  movie: ['popularity.desc', 'vote_average.desc', 'vote_count.desc', 'primary_release_date.desc'],
  tv: ['popularity.desc', 'vote_average.desc', 'vote_count.desc', 'first_air_date.desc']
};


const ARCHIVE_SEARCH = 'https://archive.org/advancedsearch.php';
const ARCHIVE_META = 'https://archive.org/metadata';
const ARCHIVE_IMG = 'https://archive.org/services/img';

function plainText(value, limit = 320) {
  if (!value) return '';
  const raw = Array.isArray(value) ? value.join(' ') : String(value);
  const text = raw
    .replace(/<[^>]+>/g, ' ')
    .replace(/&[a-z]+;/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return text.length > limit ? `${text.slice(0, limit).trimEnd()}...` : text;
}

async function archiveSearch(query, rows = 14) {
  const url = new URL(ARCHIVE_SEARCH);
  url.searchParams.set('q', query);
  for (const field of ['identifier', 'title', 'year', 'description']) url.searchParams.append('fl[]', field);
  url.searchParams.set('rows', String(rows));
  url.searchParams.set('page', '1');
  url.searchParams.set('output', 'json');
  const res = await fetch(url, { headers: { accept: 'application/json' } });
  if (!res.ok) throw new Error(`archive search ${res.status}`);
  const json = await res.json();
  return json?.response?.docs ?? [];
}

function archiveCard(doc) {
  return {
    id: doc.identifier,
    type: 'archive',
    title: plainText(doc.title, 90) || doc.identifier,
    overview: plainText(doc.description, 220),
    year: doc.year ? String(doc.year) : null,
    rating: null,
    poster: `${ARCHIVE_IMG}/${doc.identifier}`,
    backdrop: null
  };
}

async function archiveFiles(id) {
  const res = await fetch(`${ARCHIVE_META}/${encodeURIComponent(id)}`, { headers: { accept: 'application/json' } });
  if (!res.ok) return null;
  const meta = await res.json();
  const files = (meta?.files ?? [])
    .filter((f) => /\.mp4$/i.test(f.name ?? '') && Number(f.size ?? 0) > 1_000_000)
    .sort((a, b) => Number(b.size ?? 0) - Number(a.size ?? 0));
  return { meta, files };
}

const cache = new Map();
const TTL = 5 * 60 * 1000;

async function tmdb(endpoint, params = {}) {
  const url = new URL(`https://api.themoviedb.org/3${endpoint}`);
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && v !== '') url.searchParams.set(k, String(v));
  }
  const key = url.toString();
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < TTL) return hit.value;

  const headers = { accept: 'application/json' };
  if (TMDB_KEY.startsWith('ey')) headers.authorization = `Bearer ${TMDB_KEY}`;
  else url.searchParams.set('api_key', TMDB_KEY);

  const res = await fetch(url, { headers });
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`tmdb ${res.status}: ${text.slice(0, 200)}`);
  }
  const json = await res.json();
  cache.set(key, { at: Date.now(), value: json });
  return json;
}

function card(raw, type) {
  return {
    id: String(raw.id),
    type,
    title: raw.title || raw.name || 'Untitled',
    overview: raw.overview || '',
    year: (raw.release_date || raw.first_air_date || '').slice(0, 4) || null,
    rating: typeof raw.vote_average === 'number' ? Number(raw.vote_average.toFixed(1)) : null,
    poster: raw.poster_path ? `${IMG}/w500${raw.poster_path}` : null,
    backdrop: raw.backdrop_path ? `${IMG}/w1280${raw.backdrop_path}` : null
  };
}

function absolute(base, rel) {
  try {
    return new URL(rel, base).toString();
  } catch {
    return rel;
  }
}

function rewritePlaylist(text, baseUrl, sourceId) {
  const out = [];
  for (const line of text.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed) {
      out.push(line);
      continue;
    }
    if (trimmed.startsWith('#')) {
      out.push(
        line.replace(/URI="([^"]+)"/g, (_m, uri) => `URI="${signMediaUrl(sourceId, absolute(baseUrl, uri))}"`)
      );
      continue;
    }
    out.push(signMediaUrl(sourceId, absolute(baseUrl, trimmed)));
  }
  return out.join('\n');
}

const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

// Where a title can legally be watched, per TMDB. Only consulted when the title
// has no licensed source of its own.
async function watchProviders(type, id, region) {
  const data = await tmdb(`/${type}/${id}/watch/providers`);
  const bucket = data?.results?.[region] ?? null;
  const pack = (list) =>
    (list || [])
      .map((p) => ({ name: p.provider_name, logo: p.logo_path ? `${IMG}/w92${p.logo_path}` : null }))
      .slice(0, 8);

  return {
    region,
    link: bucket?.link || null,
    flatrate: pack(bucket?.flatrate),
    free: pack(bucket?.free),
    rent: pack(bucket?.rent),
    buy: pack(bucket?.buy)
  };
}

export function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json());

  /* ---------------------------------------------------------------- */
  /* Two-tier session: anonymous client token that upgrades to bearer  */
  /* ---------------------------------------------------------------- */

  app.use(V2, (req, res, next) => {
    const bearer = (req.get('authorization') || '').replace(/^Bearer\s+/i, '');
    const clientToken = req.get('x-client-token') || '';

    let session = readToken(bearer) || readToken(clientToken);
    if (!session) {
      session = { sub: `anon_${Math.random().toString(36).slice(2, 12)}`, tier: 'anon' };
    }

    // the server hands the working token back on every response, so an anonymous
    // visitor is silently upgraded without a round trip of its own
    const token = mintToken({ sub: session.sub, tier: session.tier });
    res.setHeader('x-user', JSON.stringify({ token, tier: session.tier, sub: session.sub }));
    res.setHeader('access-control-expose-headers', 'x-user');
    res.setHeader('access-control-allow-origin', req.get('origin') || '*');
    res.setHeader('access-control-allow-headers', 'authorization,x-client-token,x-request-lang,content-type');
    req.session = session;
    req.lang = req.get('x-request-lang') || 'en';
    next();
  });

  app.options(`${V2}/*`, (_req, res) => res.sendStatus(204));

  app.get(`${V2}/health`, (_req, res) => {
    res.json({ ok: true, tmdb: Boolean(TMDB_KEY), signedPlayback: true, uptime: process.uptime() });
  });

  app.get(`${V2}/session`, (req, res) => {
    res.json({
      tier: req.session.tier,
      subjectId: req.session.sub,
      lang: req.lang,
      playHeaderKey: PLAY_HEADER_KEY
    });
  });

  app.post(`${V2}/auth/demo`, (_req, res) => {
    const token = mintToken(
      { sub: `member_${Math.random().toString(36).slice(2, 10)}`, tier: 'member' },
      60 * 60 * 8
    );
    res.setHeader('x-user', JSON.stringify({ token, tier: 'member' }));
    res.json({ tier: 'member', token });
  });

  app.get(`${V2}/flags`, (_req, res) => {
    res.json({ rails: true, dash: true, shareUnlock: true, localeSwitch: true, signedPlayback: true });
  });

  /* ---------------------------------------------------------------- */
  /* Catalogue                                                         */
  /* ---------------------------------------------------------------- */

  // A missing key is a configuration problem, not an upstream failure. Say so
  // plainly instead of surfacing a 502 the UI cannot explain.
  app.use(V2, (req, res, next) => {
    const needsCatalogue = !req.path.startsWith('/session') && !req.path.startsWith('/flags') && !req.path.startsWith('/health') && !req.path.startsWith('/media') && !req.path.startsWith('/auth');
    if (needsCatalogue && !TMDB_KEY) {
      return res.status(503).json({
        error: 'catalogue_not_configured',
        message: 'TMDB_API_KEY is not set on this deployment. Add it to the project environment variables and redeploy.'
      });
    }
    next();
  });

  app.get(`${V2}/home`, wrap(async (_req, res) => {
    // archive.org needs no key and no licence, so the catalogue always has
    // something real to play even before a TMDB key is configured
    const archiveRail = await archiveSearch('collection:feature_films AND mediatype:movies')
      .then((docs) => ({
        id: 'archive',
        title: 'Public domain',
        items: docs.filter((doc) => doc.identifier).map(archiveCard)
      }))
      .catch(() => null);

    const [trending, movies, series, upcoming] = await Promise.all([
      tmdb('/trending/all/week'),
      tmdb('/movie/popular'),
      tmdb('/tv/popular'),
      tmdb('/movie/upcoming')
    ]);
    res.json({
      rails: [
        { id: 'trending', title: 'Trending now', items: trending.results.map((r) => card(r, r.media_type === 'tv' ? 'tv' : 'movie')) },
        ...(archiveRail ? [archiveRail] : []),
        { id: 'movies', title: 'Popular movies', items: movies.results.map((r) => card(r, 'movie')) },
        { id: 'series', title: 'Popular series', items: series.results.map((r) => card(r, 'tv')) },
        { id: 'upcoming', title: 'Coming soon', items: upcoming.results.map((r) => card(r, 'movie')) }
      ]
    });
  }));

  app.get(`${V2}/search`, wrap(async (req, res) => {
    const q = String(req.query.q || '').trim();
    if (!q) return res.json({ items: [], page: 1, totalPages: 0 });
    const data = await tmdb('/search/multi', { query: q, page: req.query.page || 1, include_adult: false });
    res.json({
      items: (data.results || [])
        .filter((r) => r.media_type === 'movie' || r.media_type === 'tv')
        .map((r) => card(r, r.media_type)),
      page: data.page,
      totalPages: Math.min(data.total_pages || 0, 500)
    });
  }));

  app.get(`${V2}/genres/:type`, wrap(async (req, res) => {
    const type = req.params.type === 'tv' ? 'tv' : 'movie';
    const data = await tmdb(`/genre/${type}/list`);
    res.json({ genres: data.genres || [] });
  }));

  app.get(`${V2}/browse/:type`, wrap(async (req, res) => {
    const type = req.params.type === 'tv' ? 'tv' : 'movie';
    // Rating sorts without a vote floor surface one-vote titles, so keep the
    // discover response usable for a "top rated" view.
    // Only fields this media type understands: a date sort named for the other
    // type is rejected upstream and would turn a filter choice into a 502.
    const allowed = SORT_FIELDS[type];
    const requested = String(req.query.sort || '');
    const sort = allowed.includes(requested) ? requested : 'popularity.desc';
    const data = await tmdb(`/discover/${type}`, {
      page: req.query.page || 1,
      with_genres: req.query.genre,
      sort_by: sort,
      'vote_count.gte': sort.startsWith('vote_average') || sort.startsWith('vote_count') ? 200 : undefined,
      // "Newest" must not surface titles dated in the future.
      'primary_release_date.lte': type === 'movie' ? new Date().toISOString().slice(0, 10) : undefined,
      'first_air_date.lte': type === 'tv' ? new Date().toISOString().slice(0, 10) : undefined
    });
    res.json({
      items: (data.results || []).map((r) => card(r, type)),
      page: data.page,
      totalPages: Math.min(data.total_pages || 0, 500)
    });
  }));

  app.get(`${V2}/subject/:type/:id`, wrap(async (req, res) => {
    const type = req.params.type === 'tv' ? 'tv' : 'movie';
    const id = req.params.id;
    const [detail, credits, similar] = await Promise.all([
      tmdb(`/${type}/${id}`),
      tmdb(`/${type}/${id}/credits`),
      tmdb(`/${type}/${id}/similar`)
    ]);
    res.json({
      ...card(detail, type),
      tagline: detail.tagline || null,
      runtime: detail.runtime ?? (detail.episode_run_time || [])[0] ?? null,
      genres: (detail.genres || []).map((g) => g.name),
      seasons: (detail.seasons || []).map((s) => ({ number: s.season_number, name: s.name, episodes: s.episode_count })),
      cast: (credits.cast || []).slice(0, 12).map((c) => ({
        id: String(c.id),
        name: c.name,
        role: c.character || null,
        photo: c.profile_path ? `${IMG}/w185${c.profile_path}` : null
      })),
      similar: (similar.results || []).slice(0, 12).map((r) => card(r, type))
    });
  }));

  /* ---------------------------------------------------------------- */
  /* Playback: per-source signed handoff                               */
  /* ---------------------------------------------------------------- */

  // Episode guide: the season the detail page opens when a series is picked.
  app.get(`${V2}/subject/tv/:id/season/:season`, wrap(async (req, res) => {
    const season = Number(req.params.season);
    if (!Number.isInteger(season) || season < 0) {
      return res.status(400).json({ error: 'bad_season', message: `Season ${req.params.season} is not a valid season number.` });
    }
    const data = await tmdb(`/tv/${req.params.id}/season/${season}`);
    res.json({
      season: data.season_number,
      name: data.name || `Season ${season}`,
      overview: data.overview || '',
      poster: data.poster_path ? `${IMG}/w342${data.poster_path}` : null,
      episodes: (data.episodes || []).map((ep) => ({
        number: ep.episode_number,
        name: ep.name || `Episode ${ep.episode_number}`,
        overview: ep.overview || '',
        runtime: ep.runtime ?? null,
        airDate: ep.air_date || null,
        rating:
          typeof ep.vote_average === 'number' && ep.vote_average > 0 ? Number(ep.vote_average.toFixed(1)) : null,
        still: ep.still_path ? `${IMG}/w300${ep.still_path}` : null
      }))
    });
  }));

  // Cast and crew pages: who they are plus what they are known for.
  app.get(`${V2}/person/:id`, wrap(async (req, res) => {
    const [person, credits] = await Promise.all([
      tmdb(`/person/${req.params.id}`),
      tmdb(`/person/${req.params.id}/combined_credits`)
    ]);
    res.json({
      id: String(person.id),
      name: person.name,
      photo: person.profile_path ? `${IMG}/w342${person.profile_path}` : null,
      biography: person.biography || '',
      birthday: person.birthday || null,
      deathday: person.deathday || null,
      placeOfBirth: person.place_of_birth || null,
      department: person.known_for_department || null,
      // Talk, news and reality appearances dominate raw popularity, so keep the
      // "Known for" row to actual titles.
      knownFor: (credits.cast || [])
        .filter((c) => c.media_type === 'movie' || c.media_type === 'tv')
        .filter((c) => !(c.genre_ids || []).some((id) => [10767, 10763, 10764].includes(id)))
        // Talk-show guest spots are credited as "Self", not as a role.
        .filter((c) => !/^self\b/i.test(c.character || ''))
        .sort((a, b) => (b.popularity || 0) - (a.popularity || 0))
        .slice(0, 20)
        .map((c) => card(c, c.media_type))
    });
  }));

  app.get(`${V2}/archive/home`, wrap(async (_req, res) => {
    const docs = await archiveSearch('collection:feature_films AND mediatype:movies');
    res.json({
      rail: { id: 'archive', title: 'Public domain', items: docs.filter((d) => d.identifier).map(archiveCard) }
    });
  }));

  app.get(`${V2}/archive/:id`, wrap(async (req, res) => {
    const id = String(req.params.id);
    const found = await archiveFiles(id);
    if (!found) return res.status(404).json({ error: 'not_found', message: 'No such film on archive.org' });
    const info = found.meta?.metadata ?? {};
    const subjects = Array.isArray(info.subject)
      ? info.subject
      : String(info.subject || '').split(/[;,]/).map((x) => x.trim()).filter(Boolean);

    res.json({
      id,
      type: 'archive',
      title: plainText(info.title, 90) || id,
      overview: plainText(info.description, 600),
      year: info.year ? String(info.year) : info.date ? String(info.date).slice(0, 4) : null,
      rating: null,
      poster: `${ARCHIVE_IMG}/${id}`,
      backdrop: null,
      tagline: null,
      runtime: null,
      genres: subjects.slice(0, 4),
      seasons: [],
      cast: [],
      similar: []
    });
  }));

  app.get(`${V2}/archive/:id/play`, wrap(async (req, res) => {
    const id = String(req.params.id);
    const found = await archiveFiles(id);
    if (!found) return res.status(404).json({ error: 'not_found', message: 'No such film on archive.org' });
    if (!found.files.length) {
      return res.status(404).json({ error: 'no_stream', message: 'This film has no playable MP4 on archive.org' });
    }

    const sources = found.files.slice(0, 2).map((file, index) => {
      const upstream = `https://archive.org/download/${encodeURIComponent(id)}/${file.name.split('/').map(encodeURIComponent).join('/')}`;
      return {
        sourceId: 'mp4',
        label: index === 0 ? 'Direct' : 'Alternate',
        playbackType: 'mp4',
        format: 'MP4',
        resolutions: index === 0 ? 'Source' : 'Alternate',
        url: signMediaUrl('mp4', upstream, 60 * 60 * 2),
        // A native src cannot carry a header, so the expiring signature is the
        // credential for this path. The edge enforces that.
        signHeaderKey: '',
        signCookie: '',
        protected: true
      };
    });

    res.json({
      subjectId: id,
      playSessionId: `${Date.now()}_${Math.random().toString(36).slice(2, 10)}`,
      available: true,
      region: watchRegion(),
      gate: { limited: false, freeSeconds: 0 },
      sources
    });
  }));

  app.get(`${V2}/subject/:type/:id/play`, wrap(async (req, res) => {
    const type = req.params.type === 'tv' ? 'tv' : 'movie';
    const season = Number(req.query.season) || null;
    const episode = Number(req.query.episode) || null;
    const playSessionId = `${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;

    // One entry per title, so the film that plays is always the film whose card
    // was clicked. A missing entry is answered honestly with provider links.
    const sources = sourcesFor(type, req.params.id, season, episode).map((s) => ({
      sourceId: s.sourceId,
      label: s.label,
      playbackType: s.playbackType === 'dash' ? 'dash' : 'hls',
      format: s.format || (s.playbackType === 'dash' ? 'DASH' : 'HLS'),
      resolutions: s.resolutions || 'Auto',
      url: signMediaUrl(s.sourceId, s.upstream),
      signHeaderKey: PLAY_HEADER_KEY,
      signCookie: playCookie(s.sourceId),
      protected: true
    }));

    const region = watchRegion();
    const providers = sources.length ? null : await watchProviders(type, req.params.id, region).catch(() => null);

    res.json({
      subjectId: req.params.id,
      playSessionId,
      available: sources.length > 0,
      region,
      gate: { limited: false, freeSeconds: 0 },
      sources,
      providers
    });
  }));

  /* ---------------------------------------------------------------- */
  /* Media edge: enforces the signed header per resource               */
  /* ---------------------------------------------------------------- */

  app.get(`${V2}/media/:sourceId`, wrap(async (req, res) => {
    const { sourceId } = req.params;
    const { u, exp, sig } = req.query;

    if (!verifyMediaUrl(sourceId, u, exp, sig)) {
      return res.status(403).json({ error: 'bad_signature', message: 'This media link has expired or was altered.' });
    }

    const upstream = Buffer.from(String(u), 'base64url').toString('utf8');
    const needsHeader = sourceId !== 'mp4';
    if (needsHeader && !playCookieAccepted(sourceId, req.get(PLAY_HEADER_KEY) || '')) {
      return res.status(403).json({
        error: 'missing_play_header',
        message: `This stream requires the ${PLAY_HEADER_KEY} header.`,
        header: PLAY_HEADER_KEY
      });
    }

    const upstreamRes = await fetch(upstream, { headers: { accept: '*/*' } });
    if (!upstreamRes.ok) return res.status(upstreamRes.status).end();

    const type = upstreamRes.headers.get('content-type') || 'application/octet-stream';
    const isManifest =
      type.includes('mpegurl') || type.includes('dash+xml') || upstream.endsWith('.m3u8') || upstream.endsWith('.mpd');

    if (!isManifest) {
      // Stream the bytes instead of buffering a whole film, and honour Range so
      // the browser can seek.
      res.status(upstreamRes.status);
      res.setHeader('content-type', type);
      res.setHeader('cache-control', 'public, max-age=3600');
      res.setHeader('accept-ranges', 'bytes');
      const contentRange = upstreamRes.headers.get('content-range');
      if (contentRange) res.setHeader('content-range', contentRange);
      const length = upstreamRes.headers.get('content-length');
      if (length) res.setHeader('content-length', length);
      if (!upstreamRes.body) return res.end();
      Readable.fromWeb(upstreamRes.body).pipe(res);
      return;
    }

    let body = await upstreamRes.text();

    if (upstream.endsWith('.mpd') || type.includes('dash+xml')) {
      // segments stay on the origin CDN; the manifest itself is gated here
      body = body.replace('<BaseURL>./</BaseURL>', `<BaseURL>${absolute(upstream, './')}</BaseURL>`);
      res.setHeader('content-type', 'application/dash+xml');
    } else {
      body = rewritePlaylist(body, upstream, sourceId);
      res.setHeader('content-type', 'application/vnd.apple.mpegurl');
    }

    res.setHeader('cache-control', 'no-store');
    res.send(body);
  }));

  // Anything unmatched under the prefix answers in JSON, so the client never
  // has to parse an HTML error page to find out what went wrong.
  app.use(V2, (req, res) => {
    res.status(404).json({
      error: 'not_found',
      message: `No API route for ${req.method} ${req.originalUrl}`
    });
  });

  app.use((err, _req, res, _next) => {
    const message = err instanceof Error ? err.message : 'unknown error';
    res.status(502).json({ error: 'upstream_failed', message });
  });

  return app;
}
