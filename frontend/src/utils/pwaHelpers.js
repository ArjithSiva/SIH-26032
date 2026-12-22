/**
 * Shared PWA install-button visibility rules.
 * Install buttons must be completely omitted when running in installed / standalone mode.
 */
export function shouldShowInstallButton(isStandalone) {
  return !isStandalone;
}
