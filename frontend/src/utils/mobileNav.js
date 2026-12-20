/**
 * Role-aware tab definitions for the native mobile bottom navigation bar.
 */
export function getBottomNavTabs(role) {
  if (role === 'farmer') {
    return [
      { to: '/farmer/home', label: 'Home', icon: 'home' },
      { to: '/farmer/book', label: 'Book Slot', icon: 'calendar' },
      { to: '/centres/map', label: 'DPC Map', icon: 'map' },
      { to: '/farmer/ai', label: 'Kisan AI', icon: 'sparkles' },
      { to: '/farmer/profile', label: 'Profile', icon: 'user' },
    ];
  }
  if (role === 'officer') {
    return [
      { to: '/officer/dashboard', label: 'Queue', icon: 'home' },
      { to: '/centres/schedules', label: 'Centres', icon: 'calendar' },
      { to: '/centres/map', label: 'DPC Map', icon: 'map' },
      { to: '/about', label: 'About', icon: 'user' },
    ];
  }
  if (role === 'admin') {
    return [
      { to: '/admin', label: 'Admin', icon: 'home' },
      { to: '/centres/schedules', label: 'Centres', icon: 'calendar' },
      { to: '/centres/map', label: 'DPC Map', icon: 'map' },
      { to: '/about', label: 'About', icon: 'user' },
    ];
  }
  return [
    { to: '/welcome', label: 'Home', icon: 'home' },
    { to: '/centres/schedules', label: 'Centres', icon: 'calendar' },
    { to: '/centres/map', label: 'DPC Map', icon: 'map' },
    { to: '/ivr', label: 'Voice IVR', icon: 'sparkles' },
    { to: '/farmer/login', label: 'Login', icon: 'user' },
  ];
}

export function shouldShowBottomNav(pathname) {
  if (!pathname) return true;
  return !pathname.startsWith('/kiosk/');
}
