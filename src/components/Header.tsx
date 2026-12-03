import { NavLink, useNavigate } from 'react-router-dom';
import { LOCALES, LOCALE_LABELS, type Locale } from '../i18n/locales';
import { useHref } from '../i18n/useHref';
import { useLocale } from '../i18n/LocaleContext';
import type { Tier } from '../api/client';

interface Props {
  tier: Tier;
  onSignIn: () => void;
  onSignOut: () => void;
}

const NAV = [
  { to: '/', label: 'Home' },
  { to: '/browse/movie', label: 'Films' },
  { to: '/browse/tv', label: 'Series' },
  { to: '/search', label: 'Search' },
  { to: '/list', label: 'My List' }
];

export default function Header({ tier, onSignIn, onSignOut }: Props) {
  const href = useHref();
  const navigate = useNavigate();
  const active: Locale = useLocale();

  const switchLocale = (next: Locale) => {
    const segments = window.location.pathname.split('/').filter(Boolean);
    if ((LOCALES as readonly string[]).includes(segments[0] ?? '')) segments.shift();
    const rest = `/${segments.join('/')}`;
    const target = next === 'en' ? rest : `/${next}${rest === '/' ? '' : rest}`;
    navigate(target === '//' ? '/' : target);
  };

  return (
    <header className="sticky top-0 z-40 border-b border-white/5 bg-ink-950/70 backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-7xl items-center gap-6 px-5 sm:px-8">
        <NavLink to={href('/')} className="flex items-center gap-2">
          <span className="grid h-8 w-8 place-items-center rounded-xl bg-hype-500 text-sm font-black text-white">H</span>
          <span className="text-[15px] font-semibold tracking-tight">HypeStream</span>
        </NavLink>

        <nav className="hidden items-center gap-1 md:flex">
          {NAV.map((item) => (
            <NavLink
              key={item.to}
              to={href(item.to)}
              end={item.to === '/'}
              className={({ isActive }) =>
                `rounded-full px-3 py-1.5 text-sm transition ${
                  isActive ? 'bg-white/10 text-white' : 'text-white/60 hover:text-white'
                }`
              }
            >
              {item.label}
            </NavLink>
          ))}
        </nav>

        <div className="ml-auto flex items-center gap-2">
          <select
            aria-label="Language"
            value={active}
            onChange={(event) => switchLocale(event.target.value as Locale)}
            className="rounded-full border border-white/10 bg-white/5 px-3 py-1.5 text-xs text-white/80 outline-none"
          >
            {LOCALES.map((code) => (
              <option key={code} value={code} className="bg-ink-900">
                {LOCALE_LABELS[code]}
              </option>
            ))}
          </select>

          {tier === 'member' ? (
            <button type="button" onClick={onSignOut} className="btn-ghost !px-4 !py-1.5 !text-xs">
              Sign out
            </button>
          ) : (
            <button type="button" onClick={onSignIn} className="btn-hype !px-4 !py-1.5 !text-xs">
              Sign in
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
