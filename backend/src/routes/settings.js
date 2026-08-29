const express = require('express');
const router = express.Router();
const db = require('../db');
const authService = require('../services/authService');
const XLSX = require('xlsx');
const { authenticate, authorize } = require('../middleware/auth');
const { asyncHandler, paginate } = require('../utils/helpers');

router.use(authenticate);

// GET /api/settings — all settings
router.get('/', asyncHandler(async (req, res) => {
  const keys = ['clinic', 'invoice_header', 'invoice_footer', 'gst_enabled'];
  const out = {};
  for (const k of keys) {
    const raw = await db.getSetting(k, '');
    out[k] = k === 'clinic' ? (raw ? JSON.parse(raw) : {}) : raw;
  }
  res.json(out);
}));

// PUT /api/settings/clinic
router.put('/clinic', authorize('Admin'), asyncHandler(async (req, res) => {
  const fields = ['name', 'address', 'phone', 'email', 'logo', 'gstin'];
  const data = {};
  for (const f of fields) if (req.body[f] !== undefined) data[f] = req.body[f];
  const existing = await db.getSetting('clinic', '');
  const merged = { ...JSON.parse(existing || '{}'), ...data };
  await db.setSetting('clinic', JSON.stringify(merged));
  res.json(merged);
}));

// PUT /api/settings/invoice
router.put('/invoice', authorize('Admin'), asyncHandler(async (req, res) => {
  if (req.body.invoice_header !== undefined) await db.setSetting('invoice_header', req.body.invoice_header);
  if (req.body.invoice_footer !== undefined) await db.setSetting('invoice_footer', req.body.invoice_footer);
  if (req.body.gst_enabled !== undefined) await db.setSetting('gst_enabled', req.body.gst_enabled);
  res.json({ ok: true });
}));

// GET /api/settings/users
router.get('/users', authorize('Admin'), asyncHandler(async (req, res) => {
  const { page, limit, offset } = paginate(req.query);
  let users = await db.list('users', { orderBy: ['username', 'asc'] });
  const sanitized = users.map(u => ({ id: u.id, username: u.username, email: u.email, role: u.role, status: u.status, last_login: u.last_login, created_at: u.created_at }));
  const total = sanitized.length;
  res.json({ data: sanitized.slice(offset, offset + limit), total, page, limit });
}));

// POST /api/settings/users
router.post('/users', authorize('Admin'), asyncHandler(async (req, res) => {
  const { username, password, email, role } = req.body;
  if (!username || !password) return res.status(400).json({ error: 'username and password required' });
  const user = await authService.register({ username, password, email, role: role || 'Staff' });
  res.status(201).json(user);
}));

// PUT /api/settings/users/:id (role/status/password)
router.put('/users/:id', authorize('Admin'), asyncHandler(async (req, res) => {
  const id = parseInt(req.params.id, 10);
  if (!await db.find('users', id)) return res.status(404).json({ error: 'User not found' });
  const data = {};
  if (req.body.role !== undefined) data.role = req.body.role;
  if (req.body.status !== undefined) data.status = req.body.status;
  if (req.body.email !== undefined) data.email = req.body.email;
  if (req.body.password) data.password_hash = authService.hashPassword(req.body.password);
  const user = await db.update('users', id, data);
  res.json({ id: user.id, username: user.username, role: user.role, status: user.status });
}));

// DELETE /api/settings/users/:id
router.delete('/users/:id', authorize('Admin'), asyncHandler(async (req, res) => {
  const id = parseInt(req.params.id, 10);
  if (id === req.user.id) return res.status(400).json({ error: 'Cannot delete your own account' });
  if (!await db.find('users', id)) return res.status(404).json({ error: 'User not found' });
  await db.update('users', id, { status: 'Inactive' });
  res.json({ ok: true });
}));

// POST /api/settings/backup — export full db to Excel (multiple sheets)
router.post('/backup', authorize('Admin'), asyncHandler(async (req, res) => {
  const wb = XLSX.utils.book_new();
  const tables = ['users', 'medicines', 'batches', 'suppliers', 'purchase_orders', 'sales', 'sale_items', 'transactions', 'returns', 'login_attempts'];
  for (const t of tables) {
    const rows = await db.list(t);
    const sheet = XLSX.utils.json_to_sheet(rows);
    XLSX.utils.book_append_sheet(wb, sheet, t.slice(0, 31));
  }
  const buf = XLSX.write(wb, { bookType: 'xlsx', type: 'buffer' });
  res.setHeader('Content-Disposition', `attachment; filename="pharmacy_backup_${new Date().toISOString().slice(0, 10)}.xlsx"`);
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.send(buf);
}));

module.exports = router;
