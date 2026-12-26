import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { Download, LogOut } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { useLanguage } from '../context/LanguageContext.jsx';
import { usePWA } from '../context/PWAContext.jsx';
import useAppMode from '../hooks/useAppMode.js';
import UtilityBar from './UtilityBar.jsx';
import LanguageMenu from './LanguageMenu.jsx';
import AccessibilityMenu from './AccessibilityMenu.jsx';
import NotificationBell from './NotificationBell.jsx';
import logo from '../assets/harvq-logo.png';
import { tx } from '../i18n/runtime.js';

// Tightest last. When even the tightest does not fit, items move into "More".
const DENSITY = ['px-2.5 text-[13.5px]', 'px-2 text-[12.5px]', 'px-1.5 text-[11.5px]'];
const TIGHTEST = DENSITY.length - 1;

const desktopLinkClass = (level) => ({ isActive }) =>
  `relative shrink-0 whitespace-nowrap ${DENSITY[Math.min(level, TIGHTEST)]} py-1.5 font-bold rounded-lg transition-colors ${
    isActive
      ? 'bg-primary-light text-primary'
      : 'text-ink hover:bg-surface-alt hover:text-primary'
  }`;

const iconButton =
  'grid h-10 w-10 place-items-center rounded-lg border border-border bg-paper text-ink transition-colors hover:bg-primary-light hover:text-primary';

function UnifiedProfilePill({ session, onLogout, compact }) {
  useLanguage();
  const firstName = (session.profile?.name || session.profile?.mobileNumber || 'Farmer').split(' ')[0];
  const initial = (session.profile?.name || 'F').trim().slice(0, 1).toUpperCase();

  return (
    <div
      className={`inline-flex h-10 items-center overflow-hidden rounded-full border-[1.5px] border-border bg-paper shadow-sm`}
    >
      {session.role === 'farmer' ? (
        <NavLink
          to="/farmer/profile"
          className={({ isActive }) =>
            `flex h-full items-center gap-2 pl-1.5 pr-3 no-underline transition-colors ${
              isActive ? 'bg-primary-light text-primary' : 'hover:bg-surface-alt'
            }`
          }
        >
          <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-primary text-[12px] font-bold text-white">
            {initial}
          </span>
          <span className={compact ? 'sr-only' : 'leading-tight'}>
            <span className="block max-w-[96px] truncate text-[12px] font-bold text-ink">{firstName}</span>
            <span className="block text-[10px] font-medium text-muted">{tx("Profile")}</span>
          </span>
        </NavLink>
      ) : (
        <NavLink
          to={session.role === 'admin' ? '/admin?tab=profile' : '/officer/dashboard?tab=profile'}
          className={({ isActive }) =>
            `flex h-full items-center gap-2 pl-1.5 pr-3 no-underline transition-colors ${
              isActive ? 'bg-primary-light text-primary' : 'hover:bg-surface-alt'
            }`
          }
        >
          <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-primary text-[12px] font-bold text-white">
            {initial}
          </span>
          <span className={compact ? 'sr-only' : 'leading-tight'}>
            <span className="block max-w-[96px] truncate text-[12px] font-bold text-ink">{firstName}</span>
            <span className="block text-[10px] font-medium text-muted">{tx("Profile")}</span>
          </span>
        </NavLink>
      )}

      <span className="h-5 w-px shrink-0 bg-border" aria-hidden="true" />

      <button
        type="button"
        onClick={onLogout}
        className="flex h-full shrink-0 items-center gap-1.5 px-3 text-[12px] font-bold text-ink transition-colors hover:bg-danger-light hover:text-danger"
      >
        <LogOut className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span className={compact ? 'sr-only' : 'whitespace-nowrap'}>{tx("Log out")}</span>
      </button>
    </div>
  );
}

// Procurement-centre and admin sign-in are intentionally NOT linked here —
// they live in the footer (desktop) and on the login screen (phones).
export default function Navbar() {
  const { session, logout } = useAuth();
  const { t } = useLanguage();
  const { isStandalone, triggerInstall } = usePWA();
  const appMode = useAppMode();
  const navigate = useNavigate();
  const appHome = { farmer: '/farmer/home', officer: '/officer/dashboard', admin: '/admin' }[session?.role] || '/farmer/login';

  function handleLogout() {
    logout();
    navigate(appMode ? '/farmer/login' : '/');
  }

  const desktopNavItems = [
    { to: '/welcome', label: t('nav.overview') },
    { to: '/about', label: t('nav.about') },
    ...(session?.role === 'farmer'
      ? [
          { to: '/farmer/home', label: t('nav.dashboard') },
          { to: '/farmer/book', label: t('nav.bookSlot') },
          { to: '/farmer/bookings', label: t('nav.myBookings') },
          { to: '/farmer/payments', label: t('nav.payments') },
          { to: '/farmer/ai', label: t('nav.agriAi') },
          { to: '/farmer/complaint', label: t('nav.reportIssue') },
        ]
      : !session
      ? [
          { to: '/farmer/register', label: t('nav.register') },
          { to: '/centres/schedules', label: t('nav.centres') },
        ]
      : []),
    { to: '/centres/map', label: t('centreMap.navLabel') },
  ];

  // Keep every option on one line: tighten step by step until the row fits.
  const navRef = useRef(null);
  const [level, setLevel] = useState(0);
  const [moreOpen, setMoreOpen] = useState(false);
  const labels = desktopNavItems.map((item) => tx(item.label)).join('|');
  const { pathname } = useLocation();

  useEffect(() => {
    let width = window.innerWidth;
    const reset = () => {
      if (window.innerWidth !== width) {
        width = window.innerWidth;
        setLevel(0);
      }
    };
    window.addEventListener('resize', reset);
    document.fonts?.ready.then(() => setLevel(0));
    return () => window.removeEventListener('resize', reset);
  }, []);

  useLayoutEffect(() => setLevel(0), [labels]);
  useEffect(() => setMoreOpen(false), [pathname]);

  useLayoutEffect(() => {
    const nav = navRef.current;
    if (!nav || !nav.clientWidth) return;
    if (nav.scrollWidth > nav.clientWidth + 1 && level < TIGHTEST + desktopNavItems.length - 1) setLevel(level + 1);
  });

  const hidden = Math.max(0, level - TIGHTEST);
  const shownItems = desktopNavItems.slice(0, desktopNavItems.length - hidden);
  const moreItems = desktopNavItems.slice(desktopNavItems.length - hidden);

  return (
    <header className="sticky top-0 z-30 bg-surface/95 shadow-sm backdrop-blur-sm" style={{ paddingTop: 'env(safe-area-inset-top)' }}>
      <UtilityBar />
      <div className="flex h-14 w-full items-center justify-between gap-3 px-4 lg:px-5 xl:px-8">
        <Link to={appMode ? appHome : '/welcome'} className="flex shrink-0 items-center gap-2.5">
          <img src={logo} alt="HarvQ" className="h-9 w-9 shrink-0" />
          <div className="leading-tight">
            <span className="block text-[18px] font-bold tracking-tight text-primary">HarvQ</span>
            {level === 0 && <span className="hidden text-[10.5px] font-medium text-muted xl:block">{tx("Smart Procurement Queue")}</span>}
          </div>
        </Link>

        {/* Desktop nav: always a single row. */}
        <div className="relative hidden min-w-0 flex-1 items-center justify-end gap-1 lg:flex">
          <nav ref={navRef} aria-label={tx("Primary navigation")} className="flex min-w-0 flex-1 items-center gap-0.5 overflow-hidden [&>*:first-child]:ml-auto">
            {shownItems.map((item) => (
              <NavLink key={item.to} to={item.to} className={desktopLinkClass(level)}>
                {tx(item.label)}
              </NavLink>
            ))}
          </nav>
          {moreItems.length > 0 && (
            <>
              <button type="button" aria-expanded={moreOpen} onClick={() => setMoreOpen((v) => !v)} className={desktopLinkClass(level)({ isActive: moreOpen })}>
                {tx("More")}
              </button>
              {moreOpen && (
                <div className="card animate-enter absolute right-0 top-full z-40 mt-2 flex min-w-[12rem] flex-col gap-1 !p-2">
                  {moreItems.map((item) => (
                    <NavLink key={item.to} to={item.to} className={desktopLinkClass(0)}>
                      {tx(item.label)}
                    </NavLink>
                  ))}
                </div>
              )}
            </>
          )}
        </div>

        <div className="hidden shrink-0 items-center lg:flex">
          {session ? (
            <UnifiedProfilePill session={session} onLogout={handleLogout} compact={level >= TIGHTEST} />
          ) : (
            <NavLink to="/farmer/login" className="btn-primary h-10 whitespace-nowrap rounded-full px-5 py-0 text-[13px]">
              {t('nav.login')}
            </NavLink>
          )}
        </div>

        {/* Phones and tablets: icon actions, no menu drawer */}
        <div className="flex shrink-0 items-center gap-1.5 lg:hidden">
          {!isStandalone && (
            <button
              type="button"
              onClick={triggerInstall}
              className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-lg border border-border-strong bg-primary-light px-2.5 text-[12px] font-bold text-primary"
              aria-label={tx("Install HarvQ app")}
            >
              <Download className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span className="hidden whitespace-nowrap min-[420px]:inline">{tx("Install")}</span>
            </button>
          )}
          <LanguageMenu triggerClassName={iconButton} />
          <AccessibilityMenu triggerClassName={iconButton} />
          <NotificationBell triggerClassName={iconButton} />
        </div>
      </div>
    </header>
  );
}
