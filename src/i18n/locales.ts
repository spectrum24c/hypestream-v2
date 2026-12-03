export const LOCALES = ['en', 'ar', 'fr', 'id', 'hi', 'ur', 'fil'] as const;
export type Locale = (typeof LOCALES)[number];

export const LOCALE_LABELS: Record<Locale, string> = {
  en: 'English',
  ar: 'العربية',
  fr: 'Français',
  id: 'Bahasa',
  hi: 'हिन्दी',
  ur: 'اردو',
  fil: 'Filipino'
};

export const RTL: Locale[] = ['ar', 'ur'];

export function isLocale(value?: string): value is Locale {
  return !!value && (LOCALES as readonly string[]).includes(value);
}

/** Module-level mirror of the active locale, used by the API client for X-Request-Lang. */
let activeLocale: Locale = 'en';
export function setActiveLocale(locale: Locale) {
  activeLocale = locale;
}
export function getActiveLocale(): Locale {
  return activeLocale;
}
