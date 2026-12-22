import { Link, NavLink, useNavigate } from 'react-router-dom';
import { Download, LogOut } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { useLanguage } from '../context/LanguageContext.jsx';
import { usePWA } from '../context/PWAContext.jsx';
import useAppMode from '../hooks/useAppMode.js';
import UtilityBar from './UtilityBar.jsx';
import LanguageMenu from './LanguageMenu.jsx';
import AccessibilityMenu from './AccessibilityMenu.jsx';
import logo from '../assets/harvq-logo.svg';

const desktopLinkClass = ({ isActive }) =>
  `relative whitespace-nowrap px-2.5 py-1.5 text-[13.5px] font-bold rounded-lg transition-colors ${
    isActive
      ? 'bg-primary-light text-primary'
      : 'text-ink hover:bg-surface-alt hover:text-primary'
  }`;

const iconButton =
  'grid h-10 w-10 place-items-center rounded-lg border border-border bg-paper text-ink transition-colors hover:bg-primary-light hover:text-primary';

function UnifiedProfilePill({ session, onLogout }) {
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
          <span className="leading-tight">
            <span className="block max-w-[96px] truncate text-[12px] font-bold text-ink">{firstName}</span>
            <span className="block text-[10px] font-medium text-muted">Profile</span>
          </span>
        </NavLink>
      ) : (
        <span className="flex h-full items-center gap-2 pl-2 pr-3 text-[12px] font-semibold text-muted">
          <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-primary text-[12px] font-bold text-white">
            {initial}
          </span>
          <span className="max-w-[96px] truncate">{firstName}</span>
        </span>
      )}

      <span className="h-5 w-px shrink-0 bg-border" aria-hidden="true" />

      <button
        type="button"
        onClick={onLogout}
        className="flex h-full shrink-0 items-center gap-1.5 px-3 text-[12px] font-bold text-ink transition-colors hover:bg-danger-light hover:text-danger"
      >
        <LogOut className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span className="whitespace-nowrap">Log out</span>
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

  return (
    <header className="sticky top-0 z-30 select-none bg-surface/95 backdrop-blur-sm" style={{ paddingTop: 'env(safe-area-inset-top)' }}>
      <UtilityBar />
      <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-3 border-b border-border px-4 lg:h-auto lg:py-2.5 lg:px-5">
        <Link to={appMode ? appHome : '/welcome'} className="flex shrink-0 items-center gap-2.5">
          <img src={logo} alt="HarvQ" className="h-9 w-9 shrink-0" />
          <div className="leading-tight">
            <span className="block text-[18px] font-bold tracking-tight text-primary">HarvQ</span>
            <span className="hidden text-[10.5px] font-medium text-muted xl:block">Smart Procurement Queue</span>
          </div>
        </Link>

        {/* Desktop Nav */}
        <nav aria-label="Primary navigation" className="hidden items-center gap-1 lg:flex">
          {desktopNavItems.map((item) => (
            <NavLink key={item.to} to={item.to} className={desktopLinkClass}>
              {item.label}
            </NavLink>
          ))}

          <div className="ml-2 flex shrink-0 items-center">
            {session ? (
              <UnifiedProfilePill session={session} onLogout={handleLogout} />
            ) : (
              <NavLink
                to="/farmer/login"
                className="btn-primary h-10 whitespace-nowrap rounded-full px-5 py-0 text-[13px]"
              >
                {t('nav.login')}
              </NavLink>
            )}
          </div>
        </nav>

        {/* Phones and tablets: icon actions, no menu drawer */}
        <div className="flex shrink-0 items-center gap-2 lg:hidden">
          {!isStandalone && (
            <button
              type="button"
              onClick={triggerInstall}
              className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-lg border border-border-strong bg-primary-light px-2.5 text-[12px] font-bold text-primary"
              aria-label="Install HarvQ app"
            >
              <Download className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span className="whitespace-nowrap">Install</span>
            </button>
          )}
          <LanguageMenu triggerClassName={iconButton} />
          <AccessibilityMenu triggerClassName={iconButton} />
          {session && (
            <button type="button" onClick={handleLogout} className={iconButton} aria-label="Log out" title="Log out">
              <LogOut className="h-[18px] w-[18px]" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
