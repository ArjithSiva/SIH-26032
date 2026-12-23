/**
 * Role-aware tab definitions for the mobile bottom navigation bar.
 * `appMode` = installed app on a phone, which has no Overview / About / IVR.
 */
export function getBottomNavTabs(role, { appMode = false } = {}) {
  if (role === 'farmer') {
    return [
      { to: '/farmer/home', label: 'Home', icon: 'home' },
      { to: '/farmer/book', label: 'Book Slot', icon: 'calendar', also: '/farmer/bookings' },
      { to: '/farmer/payments', label: 'Payments', icon: 'wallet' },
      { to: '/farmer/ai', label: 'Kisan AI', icon: 'sparkles' },
      { to: '/farmer/profile', label: 'Profile', icon: 'user' },
    ];
  }
  if (role === 'officer' || role === 'admin') {
    return [
      role === 'admin'
        ? { to: '/admin', label: 'Admin', icon: 'home' }
        : { to: '/officer/dashboard', label: 'Queue', icon: 'home' },
      { to: '/centres/schedules', label: 'Centres', icon: 'calendar' },
      { to: '/centres/map', label: 'DPC Map', icon: 'map' },
      ...(appMode ? [] : [{ to: '/about', label: 'About', icon: 'info' }]),
    ];
  }
  if (appMode) {
    return [
      { to: '/farmer/login', label: 'Login', icon: 'user' },
      { to: '/farmer/register', label: 'Register', icon: 'register' },
      { to: '/centres/schedules', label: 'Centres', icon: 'calendar' },
      { to: '/centres/map', label: 'DPC Map', icon: 'map' },
    ];
  }
  return [
    { to: '/welcome', label: 'Overview', icon: 'home' },
    { to: '/about', label: 'About', icon: 'info' },
    { to: '/centres/schedules', label: 'Centres', icon: 'calendar' },
    { to: '/centres/map', label: 'Map', icon: 'map' },
    { to: '/ivr', label: 'IVR', icon: 'phone' },
    { to: '/farmer/login', label: 'Login', icon: 'user' },
  ];
}

export function shouldShowBottomNav(pathname) {
  if (!pathname) return true;
  // Staff panels draw their own bottom tabs.
  return !pathname.startsWith('/kiosk/') && pathname !== '/admin' && pathname !== '/officer/dashboard';
}
