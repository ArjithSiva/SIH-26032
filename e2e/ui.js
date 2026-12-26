// Browser checks against the production build with a mocked API (no database).
// Run: (cd frontend && npm run build && npx vite preview --port 4173 --host 127.0.0.1) then `npm test` here.
const { chromium } = require('playwright');
const BASE = 'http://127.0.0.1:4173';
const shots = __dirname + '/shots';
require('fs').mkdirSync(shots, { recursive: true });
const today = new Date(Date.now() + 5.5 * 3600e3).toISOString().slice(0, 10);
const booking = { _id: 'b1', token: 'TNJ-014-PD-001', farmer: { _id: 'f1', name: 'Murugan S', mobileNumber: '9876543210' }, centre: { _id: 'c1', name: 'Test DPC', codePrefix: 'TNJ-014' }, date: today, startTime: '09:00', endTime: '10:00', queueStatus: 'waiting', procurementStage: 'checked_in', paymentStatus: 'pending', callRequestedAt: new Date().toISOString(), slot: 's1' };
const farmer = { _id: 'f1', name: 'Murugan S', mobileNumber: '9876543210', preferredLanguage: 'en', preferences: {}, district: 'Thanjavur', policyAcceptedAt: today };
const summary = { total: 1, processed: 0, waiting: 1, remainingToday: 1 };

function reply(path) {
  if (path === '/auth/farmer/request-otp' || path.endsWith('/request-otp')) return { message: 'ok', smsUnavailable: true };
  if (path === '/calls/status') return { enabled: true };
  if (path.startsWith('/calls/') && path.endsWith('/join')) return [503, { message: 'Voice calls are not set up yet' }];
  if (path === '/push/key') return { publicKey: null };
  if (path.startsWith('/bookings/token/')) return { booking, queue: { aheadCount: 2, estimatedWaitMinutes: 20 } };
  if (path === '/farmers/f1') return farmer;
  if (path.startsWith('/queue/')) return { date: today, bookings: [booking], summary };
  if (path === '/officer/today') return [503, { message: 'mock' }];
  if (path === '/centres/c1') return booking.centre;
  if (path === '/centres') return [booking.centre];
  return [];
}

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined });
  const results = [];
  const check = (name, ok, extra = '') => results.push(`${ok ? 'PASS' : 'FAIL'} ${name} ${extra}`);

  async function open(session, path, sw = 'block') {
    const context = await browser.newContext({ viewport: { width: 375, height: 780 }, serviceWorkers: sw });
    await context.route('**/api/**', (route) => {
      const r = reply(new URL(route.request().url()).pathname.replace('/api', ''));
      const [status, body] = Array.isArray(r) && typeof r[0] === 'number' ? r : [200, r];
      route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
    });
    await context.addInitScript((s) => {
      localStorage.setItem('harvq-setup-done', '1');
      if (s && !sessionStorage.getItem('seeded')) {
        sessionStorage.setItem('seeded', '1');
        localStorage.setItem('session', JSON.stringify(s));
        localStorage.setItem('authToken', 'test');
      }
    }, session);
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(BASE + path);
    await page.waitForTimeout(3500);
    return { context, page, errors };
  }
  const fits = (page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
  async function finish(name, { context, page, errors }) {
    check(`${name}: no page errors`, errors.length === 0, errors.join(' | '));
    check(`${name}: fits 375px`, await fits(page));
    await page.screenshot({ path: `${shots}/${name}.png`, fullPage: false });
    await context.close();
  }
  const farmerSession = { token: 'test', role: 'farmer', profile: farmer };

  try {
    let s = await open(null, '/staff/login');
    check('password field is a real input', (await s.page.locator('input[type=password]').count()) > 0);
    await finish('staff-login', s);

    s = await open(null, '/farmer/login');
    await s.page.locator('textarea, input[type=tel], input').first().fill('9111111111');
    await s.page.screenshot({ path: shots + '/farmer-login-before.png' });
    await s.page.locator('form button[type=submit]').first().click({ timeout: 5000 }).catch(async (e) => { results.push('CLICK ' + e.message.split('\n').filter((l) => l.includes('intercepts')).slice(0, 2).join(' ')); await s.page.locator('form button[type=submit]').first().press('Enter'); });
    await s.page.waitForTimeout(1000);
    check('no-SMS message shown', await s.page.getByText('only demo numbers can sign in').isVisible());
    await finish('farmer-login', s);

    s = await open(farmerSession, '/farmer/settings');
    const sw = s.page.getByText('Phone notifications', { exact: true });
    check('notification switch shown', await sw.isVisible());
    await sw.scrollIntoViewIfNeeded();
    await finish('settings', s);

    s = await open(farmerSession, `/farmer/track/${booking.token}`);
    const call = s.page.getByRole('button', { name: 'Call centre' });
    check('call button shown', await call.isVisible());
    await call.scrollIntoViewIfNeeded();
    await call.click();
    await s.page.waitForTimeout(800);
    check('call failure is explained', await s.page.getByText('Voice calls are not set up yet').isVisible());
    await finish('track', s);

    s = await open({ token: 'test', role: 'officer', profile: { _id: 'o1', name: 'Officer', centre: 'c1', centreName: 'Test DPC' } }, '/officer/dashboard?tab=queue');
    const join = s.page.getByRole('button', { name: 'Join call' });
    check('officer sees Join call', (await join.count()) > 0);
    if (await join.count()) await join.first().scrollIntoViewIfNeeded();
    await finish('officer', s);

    // Offline gate pass with the real service worker.
    s = await open(farmerSession, `/farmer/track/${booking.token}`, 'allow');
    await s.page.evaluate(() => navigator.serviceWorker.ready);
    await s.page.reload();
    await s.page.waitForTimeout(3000);
    await s.context.setOffline(true);
    await s.page.reload().catch((e) => check('offline reload', false, e.message));
    await s.page.waitForTimeout(3000);
    check('offline: token shown', await s.page.getByText(booking.token).first().isVisible());
    check('offline: QR shown', (await s.page.locator('img[src^="data:image"]').count()) > 0);
    check('offline: no call button', (await s.page.getByRole('button', { name: 'Call centre' }).count()) === 0);
    await finish('offline-pass', s);
  } catch (err) {
    results.push('ERROR ' + err.message.slice(0, 500));
  }
  await browser.close();
  console.log(results.join('\n'));
  if (results.some((r) => !r.startsWith('PASS'))) process.exitCode = 1;
})();
