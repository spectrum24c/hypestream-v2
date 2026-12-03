import crypto from 'node:crypto';

const SECRET = process.env.PLAY_SIGNING_SECRET || 'dev-only-change-me';
export const PLAY_HEADER_KEY = 'x-play-key';

/** Compact signed token: base64url(payload).hmac */
export function mintToken(payload, ttlSeconds = 60 * 60 * 24 * 30) {
  const body = { ...payload, iat: Math.floor(Date.now() / 1000) };
  body.exp = body.iat + ttlSeconds;
  const raw = Buffer.from(JSON.stringify(body)).toString('base64url');
  const mac = crypto.createHmac('sha256', SECRET).update(raw).digest('base64url');
  return `${raw}.${mac}`;
}

export function readToken(token) {
  if (!token || typeof token !== 'string' || !token.includes('.')) return null;
  const [raw, mac] = token.split('.');
  const expected = crypto.createHmac('sha256', SECRET).update(raw).digest('base64url');
  if (mac.length !== expected.length) return null;
  if (!crypto.timingSafeEqual(Buffer.from(mac), Buffer.from(expected))) return null;
  try {
    const body = JSON.parse(Buffer.from(raw, 'base64url').toString('utf8'));
    if (body.exp && body.exp < Math.floor(Date.now() / 1000)) return null;
    return body;
  } catch {
    return null;
  }
}

const COOKIE_WINDOW_SECONDS = 600;

/**
 * Signed cookie the media edge expects. It is scoped to the source, not to one
 * URI, so the manifest and every segment share one credential. It rotates on a
 * fixed window and the edge accepts the previous window for grace.
 */
export function playCookie(sourceId, windowIndex = Math.floor(Date.now() / 1000 / COOKIE_WINDOW_SECONDS)) {
  return crypto
    .createHmac('sha256', SECRET)
    .update(`play|${sourceId}|${windowIndex}`)
    .digest('base64url')
    .slice(0, 32);
}

export function playCookieAccepted(sourceId, presented) {
  if (!presented) return false;
  const windowIndex = Math.floor(Date.now() / 1000 / COOKIE_WINDOW_SECONDS);
  return [windowIndex, windowIndex - 1].some((index) => {
    const expected = playCookie(sourceId, index);
    return presented.length === expected.length && crypto.timingSafeEqual(Buffer.from(presented), Buffer.from(expected));
  });
}

/** Signed, expiring media URL. Signature binds the exact upstream resource. */
export function signMediaUrl(sourceId, upstream, ttlSeconds = 60 * 30) {
  const exp = Math.floor(Date.now() / 1000) + ttlSeconds;
  const u = Buffer.from(upstream).toString('base64url');
  const sig = crypto
    .createHmac('sha256', SECRET)
    .update(`${sourceId}|${u}|${exp}`)
    .digest('base64url');
  return `/api/v2/media/${sourceId}?u=${u}&exp=${exp}&sig=${sig}`;
}

export function verifyMediaUrl(sourceId, u, exp, sig) {
  if (!u || !exp || !sig) return false;
  if (Number(exp) < Math.floor(Date.now() / 1000)) return false;
  const expected = crypto
    .createHmac('sha256', SECRET)
    .update(`${sourceId}|${u}|${exp}`)
    .digest('base64url');
  if (sig.length !== expected.length) return false;
  return crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected));
}
