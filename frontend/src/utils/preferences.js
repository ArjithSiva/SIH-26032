export const SETUP_DONE_KEY = 'harvq-setup-done';
export const USER_PREFS_KEY = 'harvq-farmer-prefs';
export const A11Y_PREFS_KEY = 'harvq-a11y-prefs';
export const SETUP_SKIP_PATHS = ['/farmer/track/', '/kiosk/', '/officer/', '/admin', '/staff/', '/change-password'];

export const DEFAULT_USER_PREFS = {
  autoReadAi: false,
  speechRate: 1.0,
  voicePreference: 'default', // 'default' | 'server' | 'device'
  notifySms: true,
  notifyEmail: false,
  notifyWhatsapp: true,
  reminderHoursBefore: 2,
};

export function isSetupDone(storage = typeof localStorage !== 'undefined' ? localStorage : null) {
  try {
    return Boolean(storage?.getItem(SETUP_DONE_KEY));
  } catch {
    return false;
  }
}

export function markSetupDone(storage = typeof localStorage !== 'undefined' ? localStorage : null) {
  try {
    storage?.setItem(SETUP_DONE_KEY, '1');
  } catch {
    // Ignore storage quota/privacy mode errors.
  }
}

export function shouldShowFirstRunSetup(pathname, storage = typeof localStorage !== 'undefined' ? localStorage : null) {
  if (isSetupDone(storage)) return false;
  const path = String(pathname || '/');
  if (SETUP_SKIP_PATHS.some((prefix) => path.startsWith(prefix))) return false;
  return path === '/' || path === '/welcome' || path === '/farmer/login' || path === '/farmer/register';
}

export function loadUserPrefs(storage = typeof localStorage !== 'undefined' ? localStorage : null) {
  try {
    const raw = storage?.getItem(USER_PREFS_KEY);
    if (!raw) return { ...DEFAULT_USER_PREFS };
    const parsed = JSON.parse(raw);
    return sanitizeUserPrefs({ ...DEFAULT_USER_PREFS, ...parsed });
  } catch {
    return { ...DEFAULT_USER_PREFS };
  }
}

export function saveUserPrefs(next, storage = typeof localStorage !== 'undefined' ? localStorage : null) {
  const clean = sanitizeUserPrefs({ ...DEFAULT_USER_PREFS, ...next });
  try {
    storage?.setItem(USER_PREFS_KEY, JSON.stringify(clean));
  } catch {
    // Ignore storage errors.
  }
  return clean;
}

export function sanitizeUserPrefs(input = {}) {
  const rate = Number(input.speechRate);
  const validRate = Number.isFinite(rate) ? Math.min(1.5, Math.max(0.7, Math.round(rate * 10) / 10)) : 1.0;
  const validVoice = ['default', 'server', 'device'].includes(input.voicePreference) ? input.voicePreference : 'default';
  const validHours = [1, 2, 4, 12, 24].includes(Number(input.reminderHoursBefore)) ? Number(input.reminderHoursBefore) : 2;
  return {
    autoReadAi: Boolean(input.autoReadAi),
    speechRate: validRate,
    voicePreference: validVoice,
    notifySms: input.notifySms !== undefined ? Boolean(input.notifySms) : true,
    notifyEmail: Boolean(input.notifyEmail),
    notifyWhatsapp: input.notifyWhatsapp !== undefined ? Boolean(input.notifyWhatsapp) : true,
    reminderHoursBefore: validHours,
  };
}

/**
 * Merges server profile preferences into local state only when the user has not
 * explicitly saved local choices in this browser yet.
 */
export function mergeServerPrefs({ localUserPrefs, localA11yPrefs, localLang, serverFarmer, hasLocalSetup }) {
  const sp = serverFarmer?.preferences || {};
  const lang = hasLocalSetup && localLang ? localLang : (serverFarmer?.preferredLanguage || localLang || 'en');
  const a11y = hasLocalSetup
    ? localA11yPrefs
    : {
        ...localA11yPrefs,
        ...(sp.textSize ? { textSize: sp.textSize } : {}),
        ...(sp.highContrast !== undefined ? { highContrast: Boolean(sp.highContrast) } : {}),
        ...(sp.readableSpacing !== undefined ? { readableSpacing: Boolean(sp.readableSpacing) } : {}),
        ...(sp.reduceMotion !== undefined ? { reduceMotion: Boolean(sp.reduceMotion) } : {}),
      };
  const user = hasLocalSetup ? localUserPrefs : sanitizeUserPrefs({ ...localUserPrefs, ...sp });
  return { lang, a11y, user };
}
