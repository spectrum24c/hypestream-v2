import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, Outlet, useLocation, useRoutes } from 'react-router-dom';
import Header from './components/Header';
import Home from './pages/Home';
import Browse from './pages/Browse';
import Search from './pages/Search';
import Detail from './pages/Detail';
import Watch from './pages/Watch';
import Library from './pages/Library';
import Person from './pages/Person';
import { LOCALES, RTL, isLocale, setActiveLocale, type Locale } from './i18n/locales';
import { LocaleContext, splitLocale } from './i18n/LocaleContext';
import { getTier, onTierChange, signInDemo, signOut, type Tier } from './api/client';
import { api } from './api/endpoints';

function NotFound() {
  return (
    <div className="mx-auto max-w-2xl space-y-4 px-5 py-24 sm:px-8">
      <p className="font-display text-[36px] leading-none text-paper">Nothing here.</p>
      <p className="text-sm text-mist-400">That address does not match a page.</p>
      <Link to="/" className="btn-ghost">
        Back home
      </Link>
    </div>
  );
}

function Shell() {
  const location = useLocation();
  const [tier, setTier] = useState<Tier>(getTier());

  const locale: Locale = useMemo(() => {
    const { locale: found } = splitLocale(location.pathname);
    return isLocale(found ?? undefined) ? (found as Locale) : 'en';
  }, [location.pathname]);

  useEffect(() => onTierChange(setTier), []);

  useEffect(() => {
    // session bootstrap: an anonymous visitor receives a working token back on
    // the x-user header without a separate handshake
    api.session().catch(() => undefined);
  }, []);

  useEffect(() => {
    setActiveLocale(locale);
    document.documentElement.lang = locale;
    document.documentElement.dir = RTL.includes(locale) ? 'rtl' : 'ltr';
  }, [locale]);

  const handleSignIn = useCallback(() => {
    void signInDemo();
  }, []);

  const handleSignOut = useCallback(() => {
    signOut();
  }, []);

  return (
    <LocaleContext.Provider value={locale}>
      <div className="min-h-screen bg-ink-950 text-paper">
        <Header tier={tier} onSignIn={handleSignIn} onSignOut={handleSignOut} />
        <main>
          <Outlet />
        </main>
      </div>
    </LocaleContext.Provider>
  );
}

export default function App() {
  const children = useMemo(
    () => [
      { index: true, element: <Home /> },
      { path: 'search', element: <Search /> },
      { path: 'browse/:type', element: <Browse /> },
      { path: 'title/:type/:id', element: <Detail /> },
      { path: 'watch/:type/:id', element: <Watch /> },
      { path: 'actor/:id', element: <Person /> },
      { path: 'list', element: <Library /> },
      { path: '*', element: <NotFound /> }
    ],
    []
  );

  const routes = useMemo(
    () => [
      { path: '/', element: <Shell />, children },
      ...LOCALES.filter((code) => code !== 'en').map((code) => ({
        path: `/${code}`,
        element: <Shell />,
        children
      }))
    ],
    [children]
  );

  return useRoutes(routes);
}
