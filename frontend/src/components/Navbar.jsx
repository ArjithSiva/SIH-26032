import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { Download, LogOut, Menu, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { useLanguage } from '../context/LanguageContext.jsx';
import { usePWA } from '../context/PWAContext.jsx';
import { useUI } from '../context/UIContext.jsx';
import UtilityBar from './UtilityBar.jsx';
import logo from '../assets/harvq-logo.svg';

const desktopLinkClass = ({ isActive }) =>
  `relative whitespace-nowrap px-2.5 py-1.5 text-[13.5px] font-bold rounded-lg transition-colors ${
    isActive
      ? 'bg-primary-light text-primary'
      : 'text-ink hover:bg-surface-alt hover:text-primary'
  }`;

const drawerLinkClass = ({ isActive }) =>
  `flex items-center rounded-lg px-3.5 py-2.5 text-p2 font-bold no-underline transition-colors ${
    isActive
      ? 'bg-primary-light text-primary'
      : 'text-ink hover:bg-surface-alt hover:text-primary'
  }`;

function UnifiedProfilePill({ session, onLogout, onNavigate, compact = false }) {
  const firstName = (session.profile?.name || session.profile?.mobileNumber || 'Farmer').split(' ')[0];
  const initial = (session.profile?.name || 'F').trim().slice(0, 1).toUpperCase();

  return (
    <div
      className={`inline-flex h-10 items-center overflow-hidden rounded-full border-[1.5px] border-border bg-paper shadow-sm ${
        compact ? 'w-full justify-between' : ''
      }`}
    >
      {session.role === 'farmer' ? (
        <NavLink
          to="/farmer/profile"
          onClick={onNavigate}
          className={({ isActive }) =>
            `flex h-full items-center gap-2 pl-1.5 pr-3 no-underline transition-colors ${
              isActive ? 'bg-primary-light text-primary' : 'hover:bg-surface-alt'
            } ${compact ? 'flex-1' : ''}`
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
// they live in the footer and at /officer/login & /staff/login only.
export default function Navbar() {
  const { session, logout } = useAuth();
  const { t } = useLanguage();
  const { isStandalone, triggerInstall } = usePWA();
  const { mobileDrawerOpen: drawerOpen, setMobileDrawerOpen: setDrawerOpen } = useUI();
  const navigate = useNavigate();
  const { pathname } = useLocation();

  const closeDrawer = () => setDrawerOpen(false);

  // Auto-close mobile drawer whenever route changes.
  useEffect(() => {
    setDrawerOpen(false);
  }, [pathname, setDrawerOpen]);

  // Lock body scroll & dismiss on Escape while mobile drawer is open.
  useEffect(() => {
    if (!drawerOpen) return undefined;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e) => {
      if (e.key === 'Escape') setDrawerOpen(false);
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      document.removeEventListener('keydown', onKey);
    };
  }, [drawerOpen]);

  function handleLogout() {
    logout();
    setDrawerOpen(false);
    navigate('/');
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
  ];

  const workspaceDrawerItems =
    session?.role === 'farmer'
      ? [
          { to: '/farmer/home', label: t('nav.dashboard') },
          { to: '/farmer/book', label: t('nav.bookSlot') },
          { to: '/farmer/bookings', label: t('nav.myBookings') },
          { to: '/farmer/payments', label: t('nav.payments') },
          { to: '/farmer/ai', label: t('nav.agriAi') },
          { to: '/farmer/complaint', label: t('nav.reportIssue') },
        ]
      : [];

  const exploreDrawerItems = [
    { to: '/welcome', label: t('nav.overview') },
    { to: '/about', label: t('nav.about') },
    ...(!session ? [{ to: '/farmer/register', label: t('nav.register') }] : []),
    { to: '/centres/schedules', label: t('nav.centres') },
    { to: '/centres/map', label: t('centreMap.navLabel') },
    { to: '/ivr', label: t('nav.ivrDemo') },
  ];

  return (
    <header className="sticky top-0 z-30 select-none bg-surface/95 backdrop-blur-sm">
      <UtilityBar />
      <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-3 border-b border-border px-4 md:h-auto md:py-2.5 lg:px-5">
        <Link to="/welcome" className="flex shrink-0 items-center gap-2.5" onClick={closeDrawer}>
          <img src={logo} alt="HarvQ" className="h-9 w-9 shrink-0" />
          <div className="leading-tight">
            <span className="block text-[18px] font-bold tracking-tight text-primary">HarvQ</span>
            <span className="hidden text-[10.5px] font-medium text-muted xl:block">Smart Procurement Queue</span>
          </div>
        </Link>

        {/* Desktop Nav */}
        <nav aria-label="Primary navigation" className="hidden items-center gap-1 lg:flex lg:gap-1.5">
          {desktopNavItems.map((item) => (
            <NavLink key={item.to} to={item.to} className={desktopLinkClass}>
              {item.label}
            </NavLink>
          ))}

          <div className="ml-2 flex shrink-0 items-center">
            {session ? (
              <UnifiedProfilePill session={session} onLogout={handleLogout} onNavigate={closeDrawer} />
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

        {/* Mobile Actions: compact Install button (only when not installed) + Hamburger */}
        <div className="flex shrink-0 items-center gap-2 lg:hidden">
          {!isStandalone && (
            <button
              type="button"
              onClick={triggerInstall}
              className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg border border-border-strong bg-primary-light px-2.5 text-[12px] font-bold text-primary transition-colors hover:bg-primary hover:text-white"
              aria-label="Install HarvQ app"
            >
              <Download className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span className="whitespace-nowrap">Install</span>
            </button>
          )}
          <button
            type="button"
            className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-border bg-paper text-ink transition-colors hover:bg-primary-light hover:text-primary"
            onClick={() => setDrawerOpen((v) => !v)}
            aria-expanded={drawerOpen}
            aria-controls="harvq-mobile-drawer"
            aria-label={drawerOpen ? 'Close menu' : t('nav.menu')}
          >
            <motion.span
              key={drawerOpen ? 'x' : 'menu'}
              initial={{ rotate: -45, opacity: 0 }}
              animate={{ rotate: 0, opacity: 1 }}
              transition={{ duration: 0.16 }}
              className="grid place-items-center"
            >
              {drawerOpen ? <X className="h-5 w-5" aria-hidden="true" /> : <Menu className="h-5 w-5" aria-hidden="true" />}
            </motion.span>
          </button>
        </div>
      </div>

      {/* Right-Side Swipeable Animated Mobile Drawer — portaled to document.body
          so position:fixed is always viewport-anchored (never trapped by sticky/backdrop-blur or Leaflet panes). */}
      {typeof document !== 'undefined' &&
        createPortal(
          <AnimatePresence>
            {drawerOpen && (
              <>
                <motion.div
                  key="drawer-backdrop"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.2 }}
                  onClick={closeDrawer}
                  className="fixed inset-0 z-[9998] bg-ink/45 lg:hidden"
                  aria-hidden="true"
                />
                <motion.aside
                  key="drawer-panel"
                  id="harvq-mobile-drawer"
                  role="dialog"
                  aria-modal="true"
                  aria-label="Mobile navigation"
                  initial={{ x: '100%' }}
                  animate={{ x: 0 }}
                  exit={{ x: '100%' }}
                  transition={{ type: 'spring', stiffness: 360, damping: 34 }}
                  drag="x"
                  dragConstraints={{ left: 0, right: 0 }}
                  dragElastic={{ left: 0, right: 0.65 }}
                  onDragEnd={(_, info) => {
                    if (info.offset.x > 80 || info.velocity.x > 450) {
                      closeDrawer();
                    }
                  }}
                  style={{
                    paddingTop: 'max(1rem, env(safe-area-inset-top))',
                    paddingBottom: 'max(1rem, env(safe-area-inset-bottom))',
                    paddingRight: 'max(1rem, env(safe-area-inset-right))',
                  }}
                  className="fixed inset-y-0 right-0 z-[9999] flex h-[100dvh] w-[min(86vw,20rem)] flex-col overflow-hidden border-l border-border bg-surface pl-4 shadow-card-hover lg:hidden"
                >
                  {/* Drawer Header (pinned) */}
                  <div className="flex shrink-0 items-center justify-between border-b border-border pb-3">
                    <Link to="/welcome" onClick={closeDrawer} className="flex items-center gap-2.5">
                      <img src={logo} alt="HarvQ" className="h-8 w-8" />
                      <span className="text-h3 font-bold text-primary">HarvQ</span>
                    </Link>
                    <button
                      type="button"
                      onClick={closeDrawer}
                      aria-label="Close navigation drawer"
                      className="inline-flex h-11 w-11 items-center justify-center rounded-lg border border-border bg-paper text-ink hover:bg-surface-alt"
                    >
                      <X className="h-5 w-5" aria-hidden="true" />
                    </button>
                  </div>

                  {/* Scrollable Grouped Links */}
                  <nav className="mt-4 flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto overscroll-contain pr-1" aria-label="Mobile menu links">
                    {workspaceDrawerItems.length > 0 && (
                      <div>
                        <p className="mb-1.5 px-3.5 text-[11px] font-bold uppercase tracking-wider text-muted">
                          {t('nav.group.workspace')}
                        </p>
                        <div className="flex flex-col gap-1">
                          {workspaceDrawerItems.map((item, idx) => (
                            <motion.div
                              key={item.to}
                              initial={{ opacity: 0, x: 16 }}
                              animate={{ opacity: 1, x: 0 }}
                              transition={{ delay: 0.03 * idx, duration: 0.2 }}
                            >
                              <NavLink to={item.to} onClick={closeDrawer} className={drawerLinkClass}>
                                {item.label}
                              </NavLink>
                            </motion.div>
                          ))}
                        </div>
                      </div>
                    )}

                    <div>
                      <p className="mb-1.5 px-3.5 text-[11px] font-bold uppercase tracking-wider text-muted">
                        {t('nav.group.explore')}
                      </p>
                      <div className="flex flex-col gap-1">
                        {exploreDrawerItems.map((item, idx) => (
                          <motion.div
                            key={item.to}
                            initial={{ opacity: 0, x: 16 }}
                            animate={{ opacity: 1, x: 0 }}
                            transition={{ delay: 0.03 * (workspaceDrawerItems.length + idx), duration: 0.2 }}
                          >
                            <NavLink to={item.to} onClick={closeDrawer} className={drawerLinkClass}>
                              {item.label}
                            </NavLink>
                          </motion.div>
                        ))}
                        {!isStandalone && (
                          <button
                            type="button"
                            onClick={() => {
                              closeDrawer();
                              triggerInstall();
                            }}
                            className="mt-1 flex min-h-[44px] w-full min-w-0 items-center gap-2 rounded-lg border border-border-strong bg-primary-light/70 px-3.5 py-2.5 text-left text-p2 font-bold text-primary transition-colors hover:bg-primary-light"
                          >
                            <Download className="h-4 w-4 shrink-0" aria-hidden="true" />
                            <span className="truncate">{t('home.cta.installApp.label')}</span>
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Essential utility links moved from hidden mobile footer */}
                    <div className="border-t border-border pt-3 text-[12px] text-muted">
                      <p className="px-3.5 font-semibold text-ink">Support &amp; Portals</p>
                      <div className="mt-1 flex flex-wrap gap-3 px-3.5">
                        <Link to="/officer/login" onClick={closeDrawer} className="font-semibold text-muted no-underline hover:text-primary">
                          Officer Login
                        </Link>
                        <Link to="/staff/login" onClick={closeDrawer} className="font-semibold text-muted no-underline hover:text-primary">
                          State Admin
                        </Link>
                      </div>
                    </div>
                  </nav>

                  {/* Drawer Footer (pinned): Unified Profile + Log out Pill OR Login CTA */}
                  <div className="mt-3 shrink-0 border-t border-border pt-3">
                    {session ? (
                      <UnifiedProfilePill
                        session={session}
                        onLogout={handleLogout}
                        onNavigate={closeDrawer}
                        compact
                      />
                    ) : (
                      <NavLink
                        to="/farmer/login"
                        onClick={closeDrawer}
                        className="btn-primary w-full rounded-full"
                      >
                        {t('nav.login')}
                      </NavLink>
                    )}
                  </div>
                </motion.aside>
              </>
            )}
          </AnimatePresence>,
          document.body
        )}
    </header>
  );
}
