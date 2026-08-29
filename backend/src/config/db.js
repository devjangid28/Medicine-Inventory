require('dotenv').config();
const path = require('path');
const fs = require('fs');

// Database choice: use PostgreSQL if configured and reachable, otherwise
// fall back to a pure-JS file-backed store for local development/testing.
// Set DB_DRIVER=pg to force PostgreSQL, or DB_DRIVER=file to force file store.

const DB_DRIVER = process.env.DB_DRIVER || (process.env.DATABASE_URL || process.env.PGUSER ? 'pg' : 'file');
const DATA_FILE = process.env.DB_FILE || path.join(__dirname, 'data', 'db.json');

module.exports = {
  DB_DRIVER,
  DATA_FILE,
  pg: process.env.PGUSER || process.env.DATABASE_URL || null,
  pgConfig: {
    host: process.env.PGHOST || 'localhost',
    port: parseInt(process.env.PGPORT || '5432', 10),
    user: process.env.PGUSER || 'postgres',
    password: process.env.PGPASSWORD || 'postgres',
    database: process.env.PGDATABASE || 'pharmacy',
    connectionString: process.env.DATABASE_URL || null,
  },
  ensureDataDir() {
    fs.mkdirSync(path.dirname(DATA_FILE), { recursive: true });
  },
};
