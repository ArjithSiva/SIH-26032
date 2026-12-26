import api from '../api/api.js';

export const pushSupported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

const registration = () => navigator.serviceWorker.getRegistration();

const toBytes = (base64) => {
  const padded = `${base64}${'='.repeat((4 - (base64.length % 4)) % 4)}`.replace(/-/g, '+').replace(/_/g, '/');
  return Uint8Array.from(atob(padded), (c) => c.charCodeAt(0));
};

export async function isPushOn() {
  if (!pushSupported() || Notification.permission !== 'granted') return false;
  const reg = await registration();
  return Boolean(await reg?.pushManager.getSubscription());
}

/** Returns '' on success, otherwise a sentence saying why not. */
export async function enablePush() {
  if (!pushSupported()) return 'This browser cannot show phone notifications.';
  const { data } = await api.get('/push/key');
  if (!data.publicKey) return 'Phone notifications are not set up on the server yet.';
  if ((await Notification.requestPermission()) !== 'granted') return 'Allow notifications for this site, then try again.';
  const reg = await registration();
  if (!reg) return 'Reload the app once, then try again.';
  const sub = (await reg.pushManager.getSubscription())
    || (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: toBytes(data.publicKey) }));
  await api.post('/push/subscribe', sub.toJSON());
  return '';
}

// Also used on sign-out, so the next person on the phone gets nothing of yours.
export async function disablePush() {
  if (!pushSupported()) return;
  const reg = await registration();
  await (await reg?.pushManager.getSubscription())?.unsubscribe();
}
