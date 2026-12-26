require('dotenv').config();
const path = require('path');
const fs = require('fs');
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const { UPLOAD_ROOT } = require('./middleware/upload');
const { apiLimiter, authLimiter, ivrLimiter, aiLimiter } = require('./middleware/rateLimit');
const { connectMongo } = require('./lib/mongo');

const authRoutes = require('./routes/authRoutes');
const centreRoutes = require('./routes/centreRoutes');
const slotRoutes = require('./routes/slotRoutes');
const bookingRoutes = require('./routes/bookingRoutes');
const queueRoutes = require('./routes/queueRoutes');
const procurementRoutes = require('./routes/procurementRoutes');
const paymentRoutes = require('./routes/paymentRoutes');
const notificationRoutes = require('./routes/notificationRoutes');
const ivrRoutes = require('./routes/ivrRoutes');
const adminRoutes = require('./routes/adminRoutes');
const geoRoutes = require('./routes/geoRoutes');
const farmerRoutes = require('./routes/farmerRoutes');
const complaintRoutes = require('./routes/complaintRoutes');
const aiRoutes = require('./routes/aiRoutes');
const uploadRoutes = require('./routes/uploadRoutes');
const voiceRoutes = require('./routes/voiceRoutes');

// Fail fast if JWT_SECRET is missing (or too short in production).
if (!process.env.JWT_SECRET) {
  throw new Error('[security] JWT_SECRET is not set. Refusing to start without a signing secret.');
}
if (process.env.NODE_ENV === 'production' && process.env.JWT_SECRET.length < 32) {
  throw new Error('[security] JWT_SECRET must be at least 32 characters in production.');
}

// Strict CORS: exact origins from CORS_ORIGIN plus an optional project-specific
// preview regex (e.g. ^https://harvq(-[a-z0-9-]+)?\.vercel\.app$).
// Never allow wildcard "*" or a blanket "*.vercel.app" origin.
const allowedOrigins = (process.env.CORS_ORIGIN || '')
  .split(',')
  .map((o) => o.trim().replace(/\/+$/, ''))
  .filter((o) => o && o !== '*');

if (allowedOrigins.length === 0 && process.env.NODE_ENV !== 'production') {
  allowedOrigins.push('http://localhost:5173', 'http://127.0.0.1:5173');
}

let previewOriginRegex = null;
if (process.env.CORS_PREVIEW_ORIGIN_REGEX) {
  try {
    previewOriginRegex = new RegExp(process.env.CORS_PREVIEW_ORIGIN_REGEX);
  } catch (err) {
    throw new Error(`[security] Invalid CORS_PREVIEW_ORIGIN_REGEX: ${err.message}`);
  }
}

function isOriginAllowed(origin) {
  if (!origin) return true; // curl, same-origin rewrites, server-to-server, mobile clients
  const normalized = origin.replace(/\/+$/, '');
  if (allowedOrigins.includes(normalized)) return true;
  if (previewOriginRegex && previewOriginRegex.test(normalized)) return true;
  return false;
}

const corsOptions = {
  origin(origin, callback) {
    if (isOriginAllowed(origin)) return callback(null, true);
    return callback(Object.assign(new Error(`Origin not allowed by CORS: ${origin}`), { status: 403 }));
  },
  credentials: true,
  exposedHeaders: ['ETag'],
};

const app = express();

// Trust first proxy (Vercel edge / reverse proxy) so express-rate-limit
// tracks real client IPs instead of lumping proxied users together.
app.set('trust proxy', 1);
// Query values stay plain strings, so ?field[$ne]=x can never reach a database filter.
app.set('query parser', 'simple');

app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
app.use(cors(corsOptions));
app.use(express.json({ limit: '1mb' }));

// Health routes run without waiting on MongoDB.
app.get('/health', (req, res) => res.json({ status: 'ok', service: 'procurement-queue-backend' }));
app.get('/api/health', (req, res) => res.json({ status: 'ok', service: 'procurement-queue-backend' }));

// Local disk uploads (used only when Cloudinary env vars are not configured).
app.use('/uploads', express.static(UPLOAD_ROOT));

// Ensure cached MongoDB connection is ready before every /api route.
app.use('/api', async (req, res, next) => {
  if (req.path === '/health') return next();
  try {
    await connectMongo();
    return next();
  } catch (err) {
    console.error('[db] Request connection failed:', err.message);
    return res.status(503).json({ message: 'Database temporarily unavailable. Please retry.' });
  }
});

app.use('/api', apiLimiter);
app.use('/api/auth', authLimiter, authRoutes);
app.use('/api/centres', centreRoutes);
app.use('/api/slots', slotRoutes);
app.use('/api/bookings', bookingRoutes);
app.use('/api/queue', queueRoutes);
app.use('/api/procurement', procurementRoutes);
app.use('/api/payments', paymentRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/ivr', ivrLimiter, ivrRoutes);
app.use('/api/admin/export', require('./routes/exportRoutes'));
app.use('/api/admin', adminRoutes);
app.use('/api/geo', geoRoutes);
app.use('/api/farmers', farmerRoutes);
app.use('/api/complaints', complaintRoutes);
app.use('/api/ai', aiLimiter, aiRoutes);
app.use('/api/uploads', uploadRoutes);
app.use('/api/voice', voiceRoutes);
app.use('/api/push', require('./routes/pushRoutes'));
app.use('/api/calls', require('./routes/callRoutes'));
app.use('/api/cron', require('./routes/cronRoutes'));
app.use('/api/system', require('./routes/systemRoutes'));
app.use('/api/audit', require('./routes/auditRoutes'));
app.use('/api/announcements', require('./routes/announcementRoutes'));
app.use('/api/officer', require('./routes/officerRoutes'));
app.use('/api/i18n', require('./routes/i18nRoutes'));

// Optional single-port local-demo mode: serve the frontend's built dist/ folder.
if (process.env.SERVE_FRONTEND === 'true') {
  const frontendDist = path.join(__dirname, '../frontend/dist');
  if (fs.existsSync(frontendDist)) {
    app.use(express.static(frontendDist));
    app.get('*', (req, res) => {
      res.sendFile(path.join(frontendDist, 'index.html'));
    });
  } else {
    console.warn(`[server] SERVE_FRONTEND=true but ${frontendDist} doesn't exist - run "npm run build" in frontend/ first.`);
  }
}

// Fallback error handler so unexpected errors return JSON, not an HTML stack trace.
app.use((err, req, res, next) => {
  if (err && err.status === 403 && String(err.message || '').startsWith('Origin not allowed by CORS')) {
    return res.status(403).json({ message: err.message });
  }
  console.error(err);
  res.status(err.status || 500).json({ message: err.status ? err.message : 'Unexpected server error', ...err.extra });
});

module.exports = app;
module.exports.corsOptions = corsOptions;
