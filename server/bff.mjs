import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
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

// tiny .env loader so the repo stays dependency-light
const envFile = path.join(root, '.env');
if (fs.existsSync(envFile)) {
  for (const line of fs.readFileSync(envFile, 'utf8').split('\n')) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
}

const PORT = Number(process.env.PORT || 8787);
const BFF_ORIGIN = process.env.BFF_ORIGIN || `http://127.0.0.1:${PORT}`;
const TMDB_KEY = process.env.TMDB_API_KEY || '';
const V2 = '/api/v2';

// Demo fixtures: the catalogue comes from TMDB, the streams are public test assets
// so the playback contract can be exercised without shipping anyone's content.
const DEMO_HLS = 'https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8';
const DEMO_DASH = 'https://dash.akamaized.net/akamai/bbb_30fps/bbb_30fps.mpd';

const app = express();
app.use(express.json());

/* ------------------------------------------------------------------ */
/* TMDB upstream                                                       */
/* ------------------------------------------------------------------ */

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

const IMG = 'https://image.tmdb.org/t/p';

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

/* ------------------------------------------------------------------ */
/* Two-tier session: anonymous client token that upgrades to a bearer  */
/* ------------------------------------------------------------------ */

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

app.get(`${V2}/session`, (req, res) => {
  res.json({
    tier: req.session.tier,
    subjectId: req.session.sub,
    lang: req.lang,
    playHeaderKey: PLAY_HEADER_KEY
  });
});

app.post(`${V2}/auth/demo`, (req, res) => {
  const token = mintToken({ sub: `member_${Math.random().toString(36).slice(2, 10)}`, tier: 'member' }, 60 * 60 * 8);
  res.setHeader('x-user', JSON.stringify({ token, tier: 'member' }));
  res.json({ tier: 'member', token });
});

app.get(`${V2}/flags`, (_req, res) => {
  res.json({
    rails: true,
    dash: true,
    shareUnlock: true,
    localeSwitch: true,
    signedPlayback: true
  });
});

/* ------------------------------------------------------------------ */
/* Catalogue                                                           */
/* ------------------------------------------------------------------ */

const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

app.get(`${V2}/home`, wrap(async (_req, res) => {
  const [trending, movies, series, upcoming] = await Promise.all([
    tmdb('/trending/all/week'),
    tmdb('/movie/popular'),
    tmdb('/tv/popular'),
    tmdb('/movie/upcoming')
  ]);
  res.json({
    rails: [
      { id: 'trending', title: 'Trending now', items: trending.results.map((r) => card(r, r.media_type === 'tv' ? 'tv' : 'movie')) },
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
  const data = await tmdb(`/discover/${type}`, {
    page: req.query.page || 1,
    with_genres: req.query.genre,
    sort_by: req.query.sort || 'popularity.desc'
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
    seasons: (detail.seasons || []).map((s) => ({
      number: s.season_number,
      name: s.name,
      episodes: s.episode_count
    })),
    cast: (credits.cast || []).slice(0, 12).map((c) => ({
      id: String(c.id),
      name: c.name,
      role: c.character || null,
      photo: c.profile_path ? `${IMG}/w185${c.profile_path}` : null
    })),
    similar: (similar.results || []).slice(0, 12).map((r) => card(r, type))
  });
}));

/* ------------------------------------------------------------------ */
/* Playback: per-source signed handoff                                 */
/* ------------------------------------------------------------------ */

app.get(`${V2}/subject/:type/:id/play`, wrap(async (req, res) => {
  const id = req.params.id;
  const playSessionId = `${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;

  const sources = [
    {
      sourceId: 'hls',
      label: 'Auto',
      playbackType: 'hls',
      format: 'HLS',
      resolutions: 'Auto',
      upstream: DEMO_HLS
    },
    {
      sourceId: 'dash',
      label: 'DASH 1080p',
      playbackType: 'dash',
      format: 'DASH',
      resolutions: '1080p',
      upstream: DEMO_DASH
    }
  ].map((s) => ({
    sourceId: s.sourceId,
    label: s.label,
    playbackType: s.playbackType,
    format: s.format,
    resolutions: s.resolutions,
    url: signMediaUrl(s.sourceId, s.upstream),
    signHeaderKey: PLAY_HEADER_KEY,
    signCookie: playCookie(s.sourceId),
    protected: true
  }));

  res.json({
    subjectId: id,
    playSessionId,
    gate: { limited: false, freeSeconds: 0 },
    sources
  });
}));

/* ------------------------------------------------------------------ */
/* Media edge: enforces the signed header per resource                 */
/* ------------------------------------------------------------------ */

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
      // rewrite URI="..." attributes on key / map / media tags
      out.push(
        line.replace(/URI="([^"]+)"/g, (_m, uri) => {
          const abs = absolute(baseUrl, uri);
          return `URI="${signMediaUrl(sourceId, abs)}"`;
        })
      );
      continue;
    }
    out.push(signMediaUrl(sourceId, absolute(baseUrl, trimmed)));
  }
  return out.join('\n');
}

app.get(`${V2}/media/:sourceId`, wrap(async (req, res) => {
  const { sourceId } = req.params;
  const { u, exp, sig } = req.query;

  if (!verifyMediaUrl(sourceId, u, exp, sig)) {
    return res.status(403).json({ error: 'bad_signature' });
  }

  const upstream = Buffer.from(String(u), 'base64url').toString('utf8');
  const presented = req.get(PLAY_HEADER_KEY) || '';
  if (!playCookieAccepted(sourceId, presented)) {
    return res.status(403).json({ error: 'missing_play_header', header: PLAY_HEADER_KEY });
  }

  const upstreamRes = await fetch(upstream, { headers: { accept: '*/*' } });
  if (!upstreamRes.ok) return res.status(upstreamRes.status).end();

  const type = upstreamRes.headers.get('content-type') || 'application/octet-stream';
  const isManifest =
    type.includes('mpegurl') ||
    type.includes('dash+xml') ||
    upstream.endsWith('.m3u8') ||
    upstream.endsWith('.mpd');

  if (!isManifest) {
    res.setHeader('content-type', type);
    res.setHeader('cache-control', 'public, max-age=3600');
    return res.send(Buffer.from(await upstreamRes.arrayBuffer()));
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

/* ------------------------------------------------------------------ */

app.use((err, _req, res, _next) => {
  const message = err instanceof Error ? err.message : 'unknown error';
  res.status(502).json({ error: 'upstream_failed', message });
});

app.listen(PORT, () => {
  console.log(`[bff] listening on ${BFF_ORIGIN} (tmdb ${TMDB_KEY ? 'configured' : 'MISSING'})`);
});
