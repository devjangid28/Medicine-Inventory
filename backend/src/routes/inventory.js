const express = require('express');
const router = express.Router();
const db = require('../db');
const stockService = require('../services/stockService');
const { authenticate, authorize } = require('../middleware/auth');
const { asyncHandler } = require('../utils/helpers');

router.use(authenticate);

// GET /api/inventory/stock — full stock view (all meds + batches)
router.get('/stock', asyncHandler(async (req, res) => {
  // Effective rate for a medicine = price of the most recently received active
  // batch that still has stock (falls back to the latest batch overall).
  const rate = (batches, key) => {
    const active = batches.filter(b => b.status === 'Active' && !stockService.isExpired(b));
    const pool = active.length ? active : batches;
    const sorted = pool.slice().sort((a, b) => (b.id || 0) - (a.id || 0));
    const chosen = sorted.find(b => (b.quantity_available || 0) > 0) || sorted[0];
    return chosen ? Number(chosen[key]) || 0 : 0;
  };

  const medicines = await db.list('medicines', { orderBy: ['medicine_name', 'asc'] });
  const result = [];
  for (const m of medicines) {
    const batches = await db.where('batches', { medicine_id: m.id });
    const totalAvailable = batches.reduce((s, b) => s + (b.quantity_available || 0), 0);
    const totalReserved = batches.reduce((s, b) => s + (b.quantity_reserved || 0), 0);
    if (req.query.low === 'true') {
      if (totalAvailable > (m.reorder_level || 0)) continue;
    }
    result.push({
      medicine: { ...m, selling_price: rate(batches, 'selling_price'), purchase_price: rate(batches, 'purchase_price') },
      total_available: totalAvailable, total_reserved: totalReserved, batches: batches.length,
    });
  }
  res.json({ data: result, total: result.length });
}));

// GET /api/inventory/expiring — near-expiry batches
router.get('/expiring', asyncHandler(async (req, res) => {
  const days = parseInt(req.query.days || '180', 10);
  const batches = await db.list('batches');
  const out = [];
  for (const b of batches) {
    const d = stockService.daysToExpiry(b);
    if (d !== null && d >= 0 && d <= days) {
      const med = b.medicine_id ? await db.find('medicines', b.medicine_id) : null;
      out.push({ ...b, medicine_name: med ? med.medicine_name : '', days_to_expiry: d, alert_level: d <= 30 ? 'critical' : d <= 60 ? 'red' : d <= 90 ? 'orange' : 'yellow' });
    }
  }
  out.sort((a, b) => a.days_to_expiry - b.days_to_expiry);
  res.json({ data: out });
}));

// GET /api/inventory/low-stock — below reorder level
router.get('/low-stock', asyncHandler(async (req, res) => {
  const medicines = await db.list('medicines');
  const out = [];
  for (const m of medicines) {
    const batches = await db.where('batches', { medicine_id: m.id });
    const totalAvailable = batches.reduce((s, b) => s + (b.quantity_available || 0), 0);
    if (totalAvailable <= (m.reorder_level || 0) && m.reorder_level > 0) {
      out.push({ ...m, total_available: totalAvailable, reorder_level: m.reorder_level, short_by: (m.reorder_level||0) - totalAvailable });
    }
  }
  out.sort((a, b) => (a.reorder_level - a.total_available) - (b.reorder_level - b.total_available));
  res.json({ data: out });
}));

// GET /api/inventory/valuation — at cost and MRP
router.get('/valuation', asyncHandler(async (req, res) => {
  const batches = await db.list('batches');
  const medicines = await db.list('medicines');
  const medMap = {};
  for (const m of medicines) medMap[m.id] = m;
  let cost = 0, mrp = 0, batchCount = 0, skuCount = 0;
  const byCategory = {};
  for (const b of batches) {
    const av = b.quantity_available || 0;
    cost += av * (b.purchase_price || 0);
    mrp += av * (b.selling_price || 0);
    batchCount++;
    const cat = medMap[b.medicine_id] ? (medMap[b.medicine_id].category || 'Other') : 'Other';
    byCategory[cat] = byCategory[cat] || { cost: 0, mrp: 0 };
    byCategory[cat].cost += av * (b.purchase_price || 0);
    byCategory[cat].mrp += av * (b.selling_price || 0);
  }
  skuCount = medicines.length;
  res.json({ cost_value: cost, mrp_value: mrp, batchCount, skuCount, byCategory });
}));

// POST /api/inventory/adjust — stock adjustment with mandatory reason
router.post('/adjust', authorize('Admin', 'Pharmacist'), asyncHandler(async (req, res) => {
  const { batch_id, quantity, direction, reason } = req.body;
  if (!batch_id || !reason) return res.status(400).json({ error: 'batch_id and reason (mandatory) are required' });
  const result = await stockService.mutateStock({
    batchId: parseInt(batch_id, 10), quantity, direction: direction === 'add' ? 1 : -1,
    type: 'Adjustment', user: req.user, reason, reference: req.body.reference || '', ip: req.clientIp,
  });
  res.json({ ok: true, ...result });
}));

// POST /api/inventory/transfer — transfer between locations
router.post('/transfer', authorize('Admin', 'Pharmacist'), asyncHandler(async (req, res) => {
  const { batch_id, quantity, to_location, from_location } = req.body;
  if (!batch_id || !quantity || !to_location) return res.status(400).json({ error: 'batch_id, quantity and to_location required' });
  const result = await stockService.transferStock({
    batchId: parseInt(batch_id, 10), quantity, fromLocation: from_location || '', toLocation: to_location,
    user: req.user, reason: req.body.reason || '', ip: req.clientIp,
  });
  res.json(result);
}));

// POST /api/inventory/audit — physical stock audit with variance
router.post('/audit', authorize('Admin', 'Pharmacist'), asyncHandler(async (req, res) => {
  const { counts } = req.body || {}; // [{batch_id, counted}]
  if (!Array.isArray(counts) || !counts.length) return res.status(400).json({ error: 'counts array required' });
  const variances = [];
  for (const c of counts) {
    const batch = await db.find('batches', parseInt(c.batch_id, 10));
    if (!batch) continue;
    const systemQty = batch.quantity_available || 0;
    const diff = (c.counted || 0) - systemQty;
    if (diff !== 0) {
      const result = await stockService.mutateStock({
        batchId: batch.id, quantity: Math.abs(diff), direction: diff > 0 ? 1 : -1,
        type: 'Adjustment', user: req.user, reason: `Physical audit variance (counted ${c.counted}, system ${systemQty})`,
        reference: 'AUDIT', ip: req.clientIp,
      });
      variances.push({ batch_id: batch.id, batch_number: batch.batch_number, system_qty: systemQty, counted: c.counted, variance: diff, new_qty: result.next });
    }
  }
  res.json({ ok: true, variance_count: variances.length, variances });
}));

module.exports = router;
