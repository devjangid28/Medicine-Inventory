# PostgreSQL database initializer.
# Run with: npm run db:init   (requires a running PostgreSQL server)
#
# This reads db/schema.sql and executes it against the configured database.

const fs = require('fs');
const path = require('path');
const { Client } = require('pg');
require('dotenv').config();

const config = {
  connectionString: process.env.DATABASE_URL || undefined,
  host: process.env.PGHOST || 'localhost',
  port: parseInt(process.env.PGPORT || '5432', 10),
  user: process.env.PGUSER || 'postgres',
  password: process.env.PGPASSWORD || 'postgres',
  database: process.env.PGDATABASE || 'pharmacy',
};

async function init() {
  const client = new Client(config);
  await client.connect();
  const schema = fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8');
  console.log('Applying schema...');
  await client.query(schema);
  console.log('Schema applied successfully.');

  // Ensure default admin + settings exist
  const bcrypt = require('bcryptjs');
  const hash = bcrypt.hashSync('Admin@123', 10);
  const admin = await client.query('SELECT id FROM users WHERE username = $1', ['admin']);
  if (admin.rows.length === 0) {
    await client.query(
      `INSERT INTO users (username, password_hash, email, role, status)
       VALUES ($1,$2,$3,'Admin','Active')`,
      ['admin', hash, 'admin@clinic.com']
    );
    console.log('Created default admin (admin / Admin@123)');
  }
  await client.query(`INSERT INTO settings (key, value) VALUES ('clinic','{"name":"My Clinic Pharmacy","address":"123 Main Street","phone":"555-1234","email":"pharmacy@clinic.com","gstin":""}')
                      ON CONFLICT (key) DO NOTHING`);
  await client.end();
  console.log('Done. Start the API with DB_DRIVER=pg.');
}

init().catch(err => {
  console.error('DB init failed:', err.message);
  process.exit(1);
});
