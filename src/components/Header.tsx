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
  { to: '/list', label: 'My list' }
];

function NavItem({ to, label }: { to: string; label: string }) {
  const href = useHref();
  return (
    <NavLink
      to={href(to)}
      end={to === '/'}
      className={({ isActive }) =>
        `relative shrink-0 py-1 text-[13.5px] transition-colors ${
          isActive ? 'text-paper' : 'text-mist-400 hover:text-paper'
        }`
      }
    >
      {({ isActive }) => (
        <>
          {label}
          <span
            className={`absolute -bottom-0.5 left-0 h-px w-full origin-left bg-lamp-500 transition-transform duration-300 ${
              isActive ? 'scale-x-100' : 'scale-x-0'
            }`}
          />
        </>
      )}
    </NavLink>
  );
}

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
    <header className="sticky top-0 z-40 border-b border-paper/10 bg-ink-950/90 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-7xl items-center gap-8 px-5 sm:px-8">
        <NavLink to={href('/')} className="flex items-center gap-2.5">
          <span className="h-[7px] w-[7px] rounded-full bg-lamp-500 shadow-[0_0_12px_rgba(226,160,63,0.85)]" />
          <span className="font-display text-[22px] leading-none tracking-tight">HypeStream</span>
        </NavLink>

        <nav className="hidden items-center gap-6 md:flex">
          {NAV.map((item) => (
            <NavItem key={item.to} to={item.to} label={item.label} />
          ))}
        </nav>

        <div className="ml-auto flex items-center gap-2">
          <select
            aria-label="Language"
            value={active}
            onChange={(event) => switchLocale(event.target.value as Locale)}
            className="rounded-full border border-paper/15 bg-transparent px-3 py-1.5 text-xs text-mist-400 outline-none transition-colors hover:text-paper"
          >
            {LOCALES.map((code) => (
              <option key={code} value={code} className="bg-ink-900 text-paper">
                {LOCALE_LABELS[code]}
              </option>
            ))}
          </select>

          {tier === 'member' ? (
            <button
              type="button"
              onClick={onSignOut}
              className="rounded-full border border-paper/25 px-4 py-1.5 text-xs font-medium text-paper transition-colors hover:border-lamp-500 hover:text-lamp-300"
            >
              Sign out
            </button>
          ) : (
            <button
              type="button"
              onClick={onSignIn}
              className="rounded-full border border-paper/25 px-4 py-1.5 text-xs font-medium text-paper transition-colors hover:border-lamp-500 hover:text-lamp-300"
            >
              Sign in
            </button>
          )}
        </div>
      </div>

      {/* Small screens get the same destinations as a row instead of hiding them. */}
      <nav className="no-scrollbar flex gap-6 overflow-x-auto border-t border-paper/[0.06] px-5 py-2.5 sm:px-8 md:hidden">
        {NAV.map((item) => (
          <NavItem key={item.to} to={item.to} label={item.label} />
        ))}
      </nav>
    </header>
  );
}
