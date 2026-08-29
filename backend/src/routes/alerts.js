const express = require('express');
const router = express.Router();
const db = require('../db');
const stockService = require('../services/stockService');
const { authenticate, authorize } = require('../middleware/auth');
const { asyncHandler } = require('../utils/helpers');

router.use(authenticate);

// GET /api/alerts/dashboard — all alert counts + summaries
router.get('/dashboard', asyncHandler(async (req, res) => {
  const medicines = await db.list('medicines');
  const batches = await db.list('batches');

  const lowStock = [];
  for (const m of medicines) {
    const bs = batches.filter(b => b.medicine_id === m.id);
    const avail = bs.reduce((s, b) => s + (b.quantity_available || 0), 0);
    if ((m.reorder_level || 0) > 0 && avail <= m.reorder_level) lowStock.push({ medicine_id: m.id, medicine_name: m.medicine_name, available: avail, reorder_level: m.reorder_level });
  }

  const expiryBuckets = { yellow: 0, orange: 0, red: 0, critical: 0 };
  const expired = [];
  const nearExpiry = [];
  for (const b of batches) {
    const med = b.medicine_id ? medicines.find(m => m.id === b.medicine_id) : null;
    if (stockService.isExpired(b)) { expired.push({ batch_number: b.batch_number, medicine_name: med ? med.medicine_name : '', expiry_date: b.expiry_date }); continue; }
    const d = stockService.daysToExpiry(b);
    if (d === null) continue;
    if (d <= 180) expiryBuckets.yellow++;
    if (d <= 90) expiryBuckets.orange++;
    if (d <= 60) expiryBuckets.red++;
    if (d <= 30) expiryBuckets.critical++;
    if (d <= 180) nearExpiry.push({ batch_id: b.id, batch_number: b.batch_number, medicine_name: med ? med.medicine_name : '', expiry_date: b.expiry_date, days_to_expiry: d });
  }

  const pendingPOs = (await db.list('purchase_orders')).filter(p => p.status === 'Draft' || p.status === 'Issued');
  const pendingReturns = (await db.list('returns')).length;

  const notifications = await db.list('notifications', { orderBy: ['id', 'desc'] });
  const unread = notifications.filter(n => !n.is_read).length;

  res.json({
    stats: {
      total_medicines: medicines.length,
      total_batches: batches.length,
      low_stock_count: lowStock.length,
      near_expiry_180: expiryBuckets.yellow,
      near_expiry_90: expiryBuckets.orange,
      near_expiry_60: expiryBuckets.red,
      near_expiry_30: expiryBuckets.critical,
      expired_count: expired.length,
    },
    lowStock,
    nearExpiry,
    expired,
    pending_purchase_orders: pendingPOs.length,
    pending_returns: pendingReturns,
    unread_notifications: unread,
  });
}));

// GET /api/alerts — list notifications
router.get('/', asyncHandler(async (req, res) => {
  const notifications = await db.list('notifications', { orderBy: ['id', 'desc'] });
  res.json({ data: notifications });
}));

// POST /api/alerts/read — mark all read
router.post('/read', asyncHandler(async (req, res) => {
  const notifications = await db.list('notifications');
  for (const n of notifications) await db.update('notifications', n.id, { is_read: true });
  res.json({ ok: true });
}));

module.exports = router;
