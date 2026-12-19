const mongoose = require('mongoose');

function getDbName() {
  return (process.env.MONGO_DB_NAME || 'harvq').trim();
}

async function connectDB() {
  const uri = process.env.MONGODB_URI;
  const dbName = getDbName();

  if (!uri) {
    throw new Error(
      'MONGODB_URI is not set. Add it to backend/.env (or your hosting environment variables).'
    );
  }

  await mongoose.connect(uri, {
    dbName,
    serverSelectionTimeoutMS: 8000,
  });

  const { host, name } = mongoose.connection;
  console.log(`[db] Connected to ${host}/${name}`);
  return mongoose.connection;
}

connectDB.getDbName = getDbName;

module.exports = connectDB;
