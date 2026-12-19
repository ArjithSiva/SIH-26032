require('dotenv').config();
const path = require('path');
const fs = require('fs');
const express = require('express');
const http = require('http');
const cors = require('cors');
const helmet = require('helmet');
const { Server } = require('socket.io');
const { UPLOAD_ROOT } = require('./middleware/upload');
const { apiLimiter, authLimiter, ivrLimiter } = require('./middleware/rateLimit');

const connectDB = require('./config/db');
const registerSocketHandlers = require('./sockets/queueSocket');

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

const app = express();
const server = http.createServer(app);

// Fail fast if JWT_SECRET is missing (or too short in production).
if (!process.env.JWT_SECRET) {
  console.error('[security] JWT_SECRET is not set. Refusing to start without a signing secret.');
  process.exit(1);
}
if (process.env.NODE_ENV === 'production' && process.env.JWT_SECRET.length < 32) {
  console.error('[security] JWT_SECRET must be at least 32 characters in production.');
  process.exit(1);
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
    console.error('[security] Invalid CORS_PREVIEW_ORIGIN_REGEX:', err.message);
    process.exit(1);
  }
}

function isOriginAllowed(origin) {
  if (!origin) return true; // curl, server-to-server, mobile clients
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
};

const io = new Server(server, {
  cors: corsOptions,
});

app.set('io', io);
registerSocketHandlers(io);

app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
app.use(cors(corsOptions));
app.use(express.json({ limit: '1mb' }));

app.get('/health', (req, res) => res.json({ status: 'ok', service: 'procurement-queue-backend' }));
app.get('/api/health', (req, res) => res.json({ status: 'ok', service: 'procurement-queue-backend' }));
// See middleware/upload.js's note on persistence before relying on this in production.
app.use('/uploads', express.static(UPLOAD_ROOT));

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
app.use('/api/admin', adminRoutes);
app.use('/api/geo', geoRoutes);
app.use('/api/farmers', farmerRoutes);
app.use('/api/complaints', complaintRoutes);

// Optional single-port local-demo mode: serve the frontend's already-built
// static files straight from this same Express server, so a hackathon demo
// only needs one process/port (see LOCAL_DEMO.md's "Advanced" section)
// instead of running the Vite dev server separately. Opt-in via
// SERVE_FRONTEND specifically so this has zero effect on the real Render
// deployment, which serves the API only and doesn't set that variable -
// the frontend is deployed separately to Vercel there.
if (process.env.SERVE_FRONTEND === 'true') {
  const frontendDist = path.join(__dirname, '../frontend/dist');
  if (fs.existsSync(frontendDist)) {
    app.use(express.static(frontendDist));
    // SPA fallback: any GET that isn't an API/health/uploads route (already
    // handled above) falls through to index.html so client-side routing
    // (react-router) still works on a hard refresh of e.g. /farmer/login.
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
  res.status(err.status || 500).json({ message: err.status ? err.message : 'Unexpected server error' });
});

const PORT = process.env.PORT || 5000;

// Startup migrations have been moved out of server boot into the explicit,
// guarded CLI script: `npm run db:init -- --confirm`.
async function start() {
  try {
    await connectDB();
  } catch (err) {
    console.error('[db] Startup connection failed:', err.message);
  }

  server.listen(PORT, () => {
    console.log(`[server] Procurement Queue backend running on port ${PORT}`);
  });
}

start();
