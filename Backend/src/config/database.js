const mongoose = require('mongoose');
const dns = require('dns');

let connectionPromise = null;

async function connectToDB() {
  if (!process.env.MONGO_URI) {
    throw new Error('MONGO_URI environment variable is not set');
  }

  if (mongoose.connection.readyState === 1) {
    return mongoose.connection;
  }

  if (connectionPromise) {
    return connectionPromise;
  }

  connectionPromise = (async () => {
    try {
      await mongoose.connect(process.env.MONGO_URI);
      console.log('Connected to database');
      return mongoose.connection;
    } catch (err) {
      const isSrvLookupError =
        process.env.MONGO_URI.startsWith('mongodb+srv://') &&
        /querySrv|ENOTFOUND|ETIMEOUT|EREFUSED/i.test(err?.message || '');

      if (isSrvLookupError) {
        dns.setServers(['8.8.8.8', '1.1.1.1']);
        await mongoose.connect(process.env.MONGO_URI);
        console.log('Connected to database (with DNS fallback)');
        return mongoose.connection;
      }

      connectionPromise = null;
      console.error('Database connection error:', err);
      throw err;
    }
  })();

  return connectionPromise;
}

module.exports = connectToDB;
