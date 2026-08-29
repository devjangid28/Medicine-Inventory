require('dotenv').config();
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const cfg = require('./config/db');
const { errorHandler, notFound } = require('./middleware/auth');
const scheduler = require('./services/scheduler');

// Initialize store (seeds defaults for the file driver)
const store = require('./db/store');
store.load();
store.defaultSettings();

// Seed default admin if none exists
async function seed() {
  const authService = require('./services/authService');
  const existing = await require('./db').where('users', { username: 'admin' });
  if (!existing.length) {
    await require('./db').insert('users', {
      username: 'admin',
      password_hash: authService.hashPassword('Admin@123'),
      email: 'admin@clinic.com',
      role: 'Admin',
      status: 'Active',
      failed_attempts: 0,
      locked_until: null,
      last_login: null,
    });
    console.log('[seed] Created default admin user (admin / Admin@123)');
  }
}

const app = express();
app.use(helmet());
app.use(cors());
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));

// Security: rate limit auth endpoints
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 min
  max: 100,
  standardHeaders: true,
  legacyHeaders: false,
});
app.use('/api/auth', authLimiter);

// Routes
app.use('/api/auth', require('./routes/auth'));
app.use('/api/medicines', require('./routes/medicines'));
app.use('/api/batches', require('./routes/batches'));
app.use('/api/inventory', require('./routes/inventory'));
app.use('/api/sales', require('./routes/sales'));
app.use('/api/suppliers', require('./routes/suppliers'));
app.use('/api/procurement', require('./routes/procurement'));
app.use('/api/import', require('./routes/importRoutes'));
app.use('/api/reports', require('./routes/reports'));
app.use('/api/search', require('./routes/search'));
app.use('/api/alerts', require('./routes/alerts'));
app.use('/api/settings', require('./routes/settings'));

app.get('/api/health', (req, res) => res.json({ ok: true, driver: cfg.DB_DRIVER }));

app.use(notFound);
app.use(errorHandler);

const PORT = process.env.PORT || 5000;

seed()
  .then(() => {
    app.listen(PORT, () => {
      console.log(`Clinic Pharmacy API running on http://localhost:${PORT}`);
      console.log(`Database driver: ${cfg.DB_DRIVER}`);
      if (cfg.DB_DRIVER === 'file') console.log(`Data file: ${cfg.DATA_FILE}`);
    });
    scheduler.startScheduler();
  })
  .catch(err => {
    console.error('[seed] failed:', err);
  });
