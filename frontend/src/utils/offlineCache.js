const PASS_PREFIX = 'harvq-offline-pass:';
const API_CACHE_NAME = 'harvq-api-read-only';

/**
 * Save a read-only QR Gate Pass snapshot (including pre-rendered qrDataUrl)
 * so farmers can open their pass in Airplane Mode at rural DPC yards.
 */
export function saveOfflineGatePass(token, payload) {
  if (!token) return;
  try {
    localStorage.setItem(
      `${PASS_PREFIX}${token}`,
      JSON.stringify({ ...payload, savedAt: new Date().toISOString() })
    );
  } catch {
    // Ignore quota errors quietly.
  }
}

export function loadOfflineGatePass(token) {
  if (!token) return null;
  try {
    const raw = localStorage.getItem(`${PASS_PREFIX}${token}`);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

/**
 * Strict user isolation: purge ALL saved offline Gate Passes and Workbox
 * runtime API caches on logout or user switch so shared devices never leak
 * another farmer's personal pass or bookings.
 */
export async function purgeUserOfflineCaches() {
  try {
    const keysToRemove = [];
    for (let i = 0; i < localStorage.length; i += 1) {
      const k = localStorage.key(i);
      if (k && k.startsWith(PASS_PREFIX)) keysToRemove.push(k);
    }
    keysToRemove.forEach((k) => localStorage.removeItem(k));
  } catch {
    // Ignore storage errors.
  }

  try {
    if (typeof caches !== 'undefined') {
      await caches.delete(API_CACHE_NAME);
    }
  } catch {
    // Ignore cache API errors.
  }
}
