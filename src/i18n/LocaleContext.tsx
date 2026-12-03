import { createContext, useContext } from 'react';
import type { Locale } from './locales';

export const LocaleContext = createContext<Locale>('en');

export function useLocale(): Locale {
  return useContext(LocaleContext);
}

/** Reads the locale prefix out of a pathname, if present. */
export function splitLocale(pathname: string): { locale: string | null; rest: string } {
  const segments = pathname.split('/').filter(Boolean);
  if (segments.length && (['en', 'ar', 'fr', 'id', 'hi', 'ur', 'fil'] as string[]).includes(segments[0])) {
    return { locale: segments[0], rest: `/${segments.slice(1).join('/')}` };
  }
  return { locale: null, rest: pathname || '/' };
}
