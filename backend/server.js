require('dotenv').config();
const http = require('http');
const { Server } = require('socket.io');
const { connectMongo } = require('./lib/mongo');
const registerSocketHandlers = require('./sockets/queueSocket');

let app;
try {
  app = require('./app');
} catch (err) {
  console.error(err.message);
  process.exit(1);
}

const server = http.createServer(app);

// Optional Socket.IO attached ONLY in local dev / long-lived server mode.
// In serverless Vercel deployments, backend/api/index.js exports `app` directly
// and clients use ETag polling endpoints instead.
if (process.env.ENABLE_SOCKET_IO !== 'false') {
  const io = new Server(server, { cors: app.corsOptions });
  app.set('io', io);
  registerSocketHandlers(io);
}

const PORT = process.env.PORT || 5000;

async function start() {
  try {
    await connectMongo();
  } catch (err) {
    console.error('[db] Startup connection failed:', err.message);
  }

  server.listen(PORT, () => {
    console.log(`[server] Procurement Queue backend running on port ${PORT}`);
  });
}

start();
