import { NavLink, useLocation } from 'react-router-dom';
import { CalendarPlus, Home, Info, MapPin, MessageSquareText, Phone, User, UserPlus } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import useAppMode from '../hooks/useAppMode.js';
import { getBottomNavTabs, shouldShowBottomNav } from '../utils/mobileNav.js';

const ICONS = {
  home: Home,
  calendar: CalendarPlus,
  map: MapPin,
  sparkles: MessageSquareText,
  user: User,
  info: Info,
  phone: Phone,
  register: UserPlus,
};

export default function MobileBottomNav() {
  const { session } = useAuth();
  const { pathname } = useLocation();
  const appMode = useAppMode();

  if (!shouldShowBottomNav(pathname)) return null;
  const tabs = getBottomNavTabs(session?.role, { appMode });

  return (
    <nav
      aria-label="Mobile bottom navigation"
      style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
      className="fixed inset-x-0 bottom-0 z-40 select-none border-t border-border bg-surface/95 backdrop-blur-md md:hidden"
    >
      <div className="mx-auto flex h-16 max-w-lg items-stretch justify-around px-1">
        {tabs.map((tab) => {
          const Icon = ICONS[tab.icon] || Home;
          return (
            <NavLink
              key={tab.to}
              to={tab.to === '/welcome' && pathname === '/' ? '/' : tab.to}
              end
              className={({ isActive }) =>
                `relative flex min-h-[44px] min-w-0 flex-1 flex-col items-center justify-center gap-0.5 px-1 text-[10.5px] font-bold no-underline transition-colors ${
                  isActive ? 'text-primary' : 'text-muted hover:text-ink'
                }`
              }
            >
              {({ isActive }) => (
                <>
                  <span
                    className={`grid h-7 w-10 place-items-center rounded-full transition-colors ${
                      isActive ? 'bg-primary-light text-primary' : 'bg-transparent'
                    }`}
                  >
                    <Icon className="h-[18px] w-[18px]" aria-hidden="true" />
                  </span>
                  <span className="max-w-full truncate leading-none">{tab.label}</span>
                </>
              )}
            </NavLink>
          );
        })}
      </div>
    </nav>
  );
}
