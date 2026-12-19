const mongoose = require('mongoose');

const globalCache = globalThis.__harvqMongoCache || {
  conn: null,
  promise: null,
};
globalThis.__harvqMongoCache = globalCache;

function getDbName() {
  return (process.env.MONGO_DB_NAME || 'harvq').trim();
}

async function connectMongo() {
  const uri = process.env.MONGODB_URI;
  const dbName = getDbName();

  if (!uri) {
    throw new Error(
      'MONGODB_URI is not set. Add it to backend/.env (or your hosting environment variables).'
    );
  }

  if (globalCache.conn && mongoose.connection.readyState === 1) {
    return globalCache.conn;
  }

  if (!globalCache.promise) {
    globalCache.promise = mongoose
      .connect(uri, {
        dbName,
        bufferCommands: false,
        maxPoolSize: 5,
        serverSelectionTimeoutMS: 15000,
      })
      .then((m) => {
        const { host, name } = m.connection;
        console.log(`[db] Connected to ${host}/${name}`);
        globalCache.conn = m.connection;
        return m.connection;
      })
      .catch((err) => {
        globalCache.promise = null;
        globalCache.conn = null;
        throw err;
      });
  }

  return globalCache.promise;
}

module.exports = { connectMongo, getDbName };
