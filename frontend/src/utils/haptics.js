/** Guarded short haptic pulse for key confirmations (no-op on unsupported devices). */
export function tapHaptic(durationMs = 10) {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(durationMs);
    }
  } catch {
    // Ignore vibration permission or platform errors.
  }
}
