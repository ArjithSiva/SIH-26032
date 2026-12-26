require('dotenv').config();
const { connectMongo } = require('./lib/mongo');

let app;
try {
  app = require('./app');
} catch (err) {
  console.error(err.message);
  process.exit(1);
}

const PORT = process.env.PORT || 5000;

async function start() {
  try {
    await connectMongo();
  } catch (err) {
    console.error('[db] Startup connection failed:', err.message);
  }

  app.listen(PORT, () => {
    console.log(`[server] Procurement Queue backend running on port ${PORT}`);
  });
}

start();
