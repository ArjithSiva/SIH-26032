const { connectMongo, getDbName } = require('../lib/mongo');

async function connectDB() {
  return connectMongo();
}

connectDB.getDbName = getDbName;

module.exports = connectDB;
