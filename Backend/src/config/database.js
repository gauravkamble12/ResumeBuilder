const mongoose = require('mongoose');
const dns = require('dns');

async function connectToDB() {
  if (!process.env.MONGO_URI) {
    throw new Error('MONGO_URI environment variable is not set');
  }

  try {
    await mongoose.connect(process.env.MONGO_URI);
    console.log('Connected to database');
  } catch (err) {
    const isSrvLookupError =
      process.env.MONGO_URI.startsWith('mongodb+srv://') &&
      /querySrv|ENOTFOUND|ETIMEOUT|EREFUSED/i.test(err?.message || '');

    if (isSrvLookupError) {
      dns.setServers(['8.8.8.8', '1.1.1.1']);
      await mongoose.connect(process.env.MONGO_URI);
      console.log('Connected to database (with DNS fallback)');
      return;
    }

    console.error('Database connection error:', err);
    throw err;
  }
}

module.exports = connectToDB;
