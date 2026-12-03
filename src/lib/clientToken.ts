const CLIENT_TOKEN = 'hs.clientToken';
const BEARER = 'hs.bearer';

function read(key: string): string {
  try {
    return localStorage.getItem(key) ?? '';
  } catch {
    return '';
  }
}

function write(key: string, value: string) {
  try {
    if (value) localStorage.setItem(key, value);
    else localStorage.removeItem(key);
  } catch {
    /* storage disabled */
  }
}

export const clientToken = {
  get: () => read(CLIENT_TOKEN),
  set: (value: string) => write(CLIENT_TOKEN, value)
};

export const bearer = {
  get: () => read(BEARER),
  set: (value: string) => write(BEARER, value),
  clear: () => write(BEARER, '')
};
