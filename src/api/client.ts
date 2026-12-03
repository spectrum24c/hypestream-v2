import { bearer, clientToken } from '../lib/clientToken';
import { getActiveLocale } from '../i18n/locales';

const PREFIX = '/api/v2';

export type Tier = 'anon' | 'member';

type TierListener = (tier: Tier) => void;
const listeners = new Set<TierListener>();
let currentTier: Tier = bearer.get() ? 'member' : 'anon';

export function onTierChange(fn: TierListener) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

export function getTier(): Tier {
  return currentTier;
}

function adopt(payload: { token?: string; tier?: Tier }) {
  if (!payload?.token) return;
  if (payload.tier === 'member') {
    bearer.set(payload.token);
    if (currentTier !== 'member') {
      currentTier = 'member';
      listeners.forEach((fn) => fn('member'));
    }
    return;
  }
  clientToken.set(payload.token);
  if (currentTier !== 'anon') {
    currentTier = 'anon';
    listeners.forEach((fn) => fn('anon'));
  }
}

/** Pull a readable message out of whatever shape the host returned. */
export function messageFrom(detail: unknown, status: number): string {
  const seen = new Set<unknown>();
  const walk = (value: unknown, depth: number): string | null => {
    if (depth > 4 || value === null || value === undefined) return null;
    if (typeof value === 'string') return value.trim() ? value.trim() : null;
    if (typeof value === 'number' || typeof value === 'boolean') return String(value);
    if (typeof value === 'object') {
      if (seen.has(value)) return null;
      seen.add(value);
      const record = value as Record<string, unknown>;
      for (const key of ['message', 'error', 'detail', 'reason', 'code']) {
        const nested = walk(record[key], depth + 1);
        if (nested) return nested;
      }
    }
    return null;
  };

  const found = walk(detail, 0);
  if (found && !/^[0-9]+$/.test(found)) return found;
  if (status === 404) return 'The API is not reachable on this host (404).';
  return `Request failed (${status}).`;
}

function codeFrom(detail: unknown): string | undefined {
  if (detail && typeof detail === 'object' && 'error' in detail) {
    const value = (detail as Record<string, unknown>).error;
    if (typeof value === 'string') return value;
  }
  return undefined;
}

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code?: string
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

export interface RequestOptions {
  method?: 'GET' | 'POST';
  body?: unknown;
  signal?: AbortSignal;
}

/**
 * Every call goes through one prefix and one auth ladder: bearer if we have a
 * session, otherwise the anonymous client token. The server mirrors the working
 * token back on `x-user`, so a visitor is upgraded without a separate handshake.
 */
export async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const headers: Record<string, string> = {
    accept: 'application/json',
    'x-request-lang': getActiveLocale(),
    'x-client-info': JSON.stringify({ timezone: Intl.DateTimeFormat().resolvedOptions().timeZone })
  };

  const token = bearer.get();
  if (token) headers.authorization = `Bearer ${token}`;
  else {
    const anon = clientToken.get();
    if (anon) headers['x-client-token'] = anon;
  }

  if (options.body !== undefined) headers['content-type'] = 'application/json';

  const res = await fetch(`${PREFIX}${path}`, {
    method: options.method ?? 'GET',
    headers,
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
    signal: options.signal
  });

  const echoed = res.headers.get('x-user');
  if (echoed) {
    try {
      adopt(JSON.parse(echoed));
    } catch {
      /* ignore malformed echo */
    }
  }

  if (!res.ok) {
    // A host can answer with anything: JSON, plain text, or a nested error
    // object like {"error":{"code","message"}}. Never hand an object to Error,
    // which is how you end up rendering "[object Object]".
    const raw = await res.text().catch(() => '');
    let detail: unknown = null;
    try {
      detail = raw ? JSON.parse(raw) : null;
    } catch {
      detail = raw;
    }
    throw new ApiError(messageFrom(detail, res.status), res.status, codeFrom(detail));
  }

  return (await res.json()) as T;
}

/**
 * Headers a media request must carry for one signed source. The player applies
 * these at the request layer, so the credential never sits in the URL.
 */
export function mediaHeaders(source: { signHeaderKey: string; signCookie: string }): Record<string, string> {
  if (!source.signHeaderKey || !source.signCookie) return {};
  return { [source.signHeaderKey]: source.signCookie };
}

export async function signInDemo(): Promise<Tier> {
  const res = await fetch(`${PREFIX}/auth/demo`, { method: 'POST' });
  const data = (await res.json()) as { token: string; tier: Tier };
  adopt(data);
  return data.tier;
}

export function signOut() {
  bearer.clear();
  currentTier = 'anon';
  listeners.forEach((fn) => fn('anon'));
}
