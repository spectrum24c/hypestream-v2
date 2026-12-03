import { useLocale } from './LocaleContext';

/** Builds links that keep the active locale prefix. */
export function useHref() {
  const locale = useLocale();
  const prefix = locale === 'en' ? '' : `/${locale}`;
  return (path: string) => {
    if (path === '/') return prefix || '/';
    return `${prefix}${path}`;
  };
}
