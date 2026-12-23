const { Resend } = require('resend');
const { noteError, noteOk } = require('../utils/serviceStatus');

let resendClient = null;

function isMailConfigured() {
  return Boolean(
    process.env.MAIL_PROVIDER === 'resend' &&
      process.env.MAIL_API_KEY &&
      process.env.MAIL_FROM
  );
}

function getClient() {
  if (!isMailConfigured()) return null;
  if (!resendClient) {
    resendClient = new Resend(process.env.MAIL_API_KEY);
  }
  return resendClient;
}

function escapeHtml(val) {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function emailShell(title, bodyHtml) {
  return `<!DOCTYPE html>
<html lang="en">
<body style="margin:0;padding:24px;background:#FAF8F3;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#1C1917;">
  <div style="max-width:560px;margin:0 auto;background:#FFFFFF;border:1px solid #DDD5C7;border-radius:10px;overflow:hidden;">
    <div style="background:#14532D;color:#FFFFFF;padding:18px 24px;">
      <p style="margin:0;font-size:12px;letter-spacing:0.08em;text-transform:uppercase;color:#FEF3C7;font-weight:700;">HarvQ · Tamil Nadu DPC</p>
      <h1 style="margin:6px 0 0;font-size:20px;line-height:1.3;">${escapeHtml(title)}</h1>
    </div>
    <div style="padding:24px;font-size:14px;line-height:1.6;">
      ${bodyHtml}
    </div>
    <div style="padding:14px 24px;background:#F2EDE2;border-top:1px solid #DDD5C7;font-size:12px;color:#57534E;">
      This is an automated message from HarvQ Smart Procurement Queue Management.
    </div>
  </div>
</body>
</html>`;
}

/**
 * Non-blocking transactional email sender via Resend.
 * Silently returns `{ sent: false, reason }` when unconfigured or when no recipient email exists.
 */
async function sendEmail({ to, subject, html }) {
  if (!to) return { sent: false, reason: 'no_recipient' };
  const client = getClient();
  if (!client) return { sent: false, reason: 'unconfigured' };
  try {
    const { data, error } = await client.emails.send({
      from: process.env.MAIL_FROM,
      to: Array.isArray(to) ? to : [to],
      subject,
      html,
    });
    if (error) {
      console.warn('[mail] Resend error:', error.message);
      await noteError('email', error);
      return { sent: false, reason: error.message };
    }
    await noteOk('email');
    return { sent: true, id: data?.id || null };
  } catch (err) {
    console.warn('[mail] Send failed:', err.message);
    await noteError('email', err);
    return { sent: false, reason: err.message };
  }
}

async function sendBookingConfirmationEmail({ to, farmerName, booking, centre }) {
  if (!to || !booking) return { sent: false, reason: 'missing_fields' };
  const body = `
    <p style="margin-top:0;">Vanakkam <strong>${escapeHtml(farmerName || 'Farmer')}</strong>,</p>
    <p>Your procurement slot is confirmed. Present the digital gate pass token below when arriving at the centre.</p>
    <div style="margin:16px 0;padding:14px;background:#FAF8F3;border:1px solid #C2B7A3;border-radius:8px;text-align:center;">
      <p style="margin:0;font-size:11px;text-transform:uppercase;color:#57534E;font-weight:700;">Digital Gate Pass Token</p>
      <p style="margin:6px 0 0;font-family:monospace;font-size:18px;font-weight:700;color:#14532D;">${escapeHtml(booking.token)}</p>
    </div>
    <table style="width:100%;border-collapse:collapse;font-size:13px;">
      <tr><td style="padding:6px 0;color:#57534E;">Centre</td><td style="padding:6px 0;font-weight:600;text-align:right;">${escapeHtml(centre?.name || '')}${centre?.pincode ? ` (${escapeHtml(centre.pincode)})` : ''}</td></tr>
      <tr><td style="padding:6px 0;color:#57534E;">Date &amp; Slot</td><td style="padding:6px 0;font-weight:600;text-align:right;">${escapeHtml(booking.date)} · ${escapeHtml(booking.startTime)}–${escapeHtml(booking.endTime)}</td></tr>
      <tr><td style="padding:6px 0;color:#57534E;">Crop &amp; Quantity</td><td style="padding:6px 0;font-weight:600;text-align:right;">${escapeHtml(booking.crop || '—')} (${escapeHtml(booking.plannedQuantity ?? '—')} ${escapeHtml(booking.unit || 'bags')})</td></tr>
      <tr><td style="padding:6px 0;color:#57534E;">Estimated MSP</td><td style="padding:6px 0;font-weight:700;color:#14532D;text-align:right;">₹${Number(booking.estimatedValue || 0).toLocaleString('en-IN')}</td></tr>
    </table>
  `;
  return sendEmail({
    to,
    subject: `HarvQ Booking Confirmed — ${booking.token}`,
    html: emailShell('Procurement Slot Confirmed', body),
  });
}

async function sendPaymentReceiptEmail({ to, farmerName, booking }) {
  if (!to || !booking) return { sent: false, reason: 'missing_fields' };
  const amount = Number(booking.paidAmount ?? booking.estimatedValue ?? 0).toLocaleString('en-IN');
  const body = `
    <p style="margin-top:0;">Vanakkam <strong>${escapeHtml(farmerName || 'Farmer')}</strong>,</p>
    <p>Your procurement payment settlement has been completed.</p>
    <table style="width:100%;border-collapse:collapse;font-size:13px;margin:14px 0;">
      <tr><td style="padding:6px 0;color:#57534E;">Token Reference</td><td style="padding:6px 0;font-family:monospace;font-weight:700;text-align:right;">${escapeHtml(booking.token)}</td></tr>
      <tr><td style="padding:6px 0;color:#57534E;">Crop</td><td style="padding:6px 0;font-weight:600;text-align:right;">${escapeHtml(booking.crop || '—')}</td></tr>
      <tr><td style="padding:6px 0;color:#57534E;">Official MSP Rate</td><td style="padding:6px 0;font-weight:600;text-align:right;">₹${Number(booking.officialRatePerUnit || 0).toLocaleString('en-IN')} / ${escapeHtml(booking.unit || 'bag')}</td></tr>
      <tr><td style="padding:8px 0;color:#14532D;font-weight:700;border-top:1px solid #DDD5C7;">Final Payout</td><td style="padding:8px 0;font-weight:700;color:#14532D;text-align:right;border-top:1px solid #DDD5C7;">₹${amount}</td></tr>
    </table>
  `;
  return sendEmail({
    to,
    subject: `HarvQ Payment Receipt — ${booking.token}`,
    html: emailShell('Payment Settlement Receipt', body),
  });
}

async function sendAlertEmail({ to, title, message }) {
  if (!to) return { sent: false, reason: 'no_recipient' };
  const body = `<p style="margin-top:0;">${escapeHtml(message)}</p>`;
  return sendEmail({
    to,
    subject: `HarvQ Alert: ${title}`,
    html: emailShell(title, body),
  });
}

module.exports = {
  isMailConfigured,
  sendEmail,
  sendBookingConfirmationEmail,
  sendPaymentReceiptEmail,
  sendAlertEmail,
};
