const express = require('express');
const router = express.Router();
const db = require('../db');
const stockService = require('../services/stockService');
const { authenticate, authorize } = require('../middleware/auth');
const { asyncHandler, paginate } = require('../utils/helpers');

router.use(authenticate);

let poCounter = 0;
async function nextPoNumber() {
  poCounter++;
  return `PO-${new Date().getFullYear()}-${String(poCounter).padStart(4, '0')}`;
}

// Generate a PO automatically from items below reorder level
async function generatePOFromReorder(force = false) {
  const medicines = await db.list('medicines');
  const items = [];
  for (const m of medicines) {
    const batches = await db.where('batches', { medicine_id: m.id });
    const avail = batches.reduce((s, b) => s + (b.quantity_available || 0), 0);
    const reorder = m.reorder_level || 0;
    if (reorder > 0 && avail <= reorder) {
      items.push({ medicine_id: m.id, medicine_name: m.medicine_name, quantity: reorder * 2 - avail, unit_price: 0 });
    }
  }
  if (!items.length) return null;
  const po = await db.insert('purchase_orders', {
    po_number: await nextPoNumber(), supplier_id: null, supplier_name: '',
    status: 'Draft', order_date: new Date().toISOString().slice(0, 10),
    total_amount: 0, notes: force ? 'Auto-generated from reorder level' : 'Suggested from reorder level',
    created_by: null,
  });
  for (const it of items) await db.insert('purchase_order_items', { po_id: po.id, ...it });
  return db.find('purchase_orders', po.id);
}

// GET /api/procurement/purchase-orders
router.get('/purchase-orders', asyncHandler(async (req, res) => {
  const { page, limit, offset } = paginate(req.query);
  let pos = await db.list('purchase_orders', { orderBy: ['id', 'desc'] });
  const { status, from, to } = req.query;
  if (status) pos = pos.filter(p => p.status === status);
  if (from) pos = pos.filter(p => new Date(p.order_date) >= new Date(from));
  if (to) pos = pos.filter(p => new Date(p.order_date) <= new Date(to));
  const total = pos.length;
  const out = [];
  for (const p of pos.slice(offset, offset + limit)) {
    const items = await db.where('purchase_order_items', { po_id: p.id });
    out.push({ ...p, items, line_count: items.length });
  }
  res.json({ data: out, total, page, limit });
}));

// POST /api/procurement/purchase-orders — create PO
router.post('/purchase-orders', authorize('Admin', 'Pharmacist'), asyncHandler(async (req, res) => {
  const { supplier_id, supplier_name, expected_date, notes, items } = req.body;
  const po = await db.insert('purchase_orders', {
    po_number: await nextPoNumber(), supplier_id: supplier_id || null,
    supplier_name: supplier_name || '', status: 'Draft',
    order_date: new Date().toISOString().slice(0, 10),
    expected_date: expected_date || null, total_amount: 0, notes: notes || '', created_by: req.user.id,
  });
  let total = 0;
  for (const it of items || []) {
    const lineTotal = (it.quantity || 0) * (it.unit_price || 0);
    total += lineTotal;
    await db.insert('purchase_order_items', { po_id: po.id, medicine_id: it.medicine_id, medicine_name: it.medicine_name, quantity: it.quantity, unit_price: it.unit_price });
  }
  await db.update('purchase_orders', po.id, { total_amount: total });
  // Audit the PO creation
  await db.insert('transactions', {
    transaction_type: 'PO', medicine_name: '', quantity_changed: 0, previous_quantity: null, new_quantity: null,
    user_id: req.user.id, user_name: req.user.username, reason: 'Purchase order created', reference_document: po.po_number, ip_address: req.clientIp,
  });
  res.status(201).json(await db.find('purchase_orders', po.id));
}));

// POST /api/procurement/purchase-orders/generate — auto from reorder level
router.post('/purchase-orders/generate', authorize('Admin', 'Pharmacist'), asyncHandler(async (req, res) => {
  const po = await generatePOFromReorder(true);
  if (!po) return res.json({ ok: true, message: 'No items below reorder level', generated: false });
  const items = await db.where('purchase_order_items', { po_id: po.id });
  res.status(201).json({ ok: true, generated: true, po: { ...po, items } });
}));

// GET /api/procurement/purchase-orders/:id
router.get('/purchase-orders/:id', asyncHandler(async (req, res) => {
  const po = await db.find('purchase_orders', parseInt(req.params.id, 10));
  if (!po) return res.status(404).json({ error: 'PO not found' });
  const items = await db.where('purchase_order_items', { po_id: po.id });
  res.json({ ...po, items });
}));

// POST /api/procurement/grn — goods receipt note (receive stock)
router.post('/grn', authorize('Admin', 'Pharmacist'), asyncHandler(async (req, res) => {
  const { po_id, batches } = req.body; // batches = array of {medicine_id, batch_number, mfg, expiry, qty, purchase_price, selling_price, supplier_name, invoice_no, shelf}
  if (!Array.isArray(batches) || !batches.length) return res.status(400).json({ error: 'batches array required' });
  const received = [];
  for (const b of batches) {
    const existing = (await db.where('batches', { medicine_id: b.medicine_id, batch_number: b.batch_number }))[0];
    if (existing) {
      // if same batch exists, add quantity
      await stockService.receiveStock({ id: existing.id, quantity_received: b.qty, purchase_invoice_no: b.invoice_no || '', reason: 'GRN' }, req.user, req.clientIp);
      received.push({ medicine_id: b.medicine_id, batch_id: existing.id, batch_number: b.batch_number, qty: b.qty });
    } else {
      const batch = await stockService.receiveStock({
        medicine_id: b.medicine_id, batch_number: b.batch_number,
        manufacturing_date: b.mfg || null, expiry_date: b.expiry,
        purchase_price: b.purchase_price || 0, selling_price: b.selling_price || 0,
        quantity_received: b.qty, quantity_available: b.qty,
        supplier_name: b.supplier_name || '', purchase_invoice_no: b.invoice_no || '',
        shelf_location: b.shelf || '',
      }, req.user, req.clientIp);
      received.push({ medicine_id: b.medicine_id, batch_id: batch.id, batch_number: b.batch_number, qty: b.qty });
    }
  }
  if (po_id) {
    const po = await db.find('purchase_orders', parseInt(po_id, 10));
    if (po) await db.update('purchase_orders', po.id, { status: 'Received' });
  }
  res.status(201).json({ ok: true, received });
}));

// GET /api/procurement/history — purchase history
router.get('/history', asyncHandler(async (req, res) => {
  const { page, limit, offset } = paginate(req.query);
  let txs = await db.list('transactions', { orderBy: ['id', 'desc'] });
  txs = txs.filter(t => ['Purchase', 'GRN'].includes(t.transaction_type));
  const { from, to, supplier, medicine } = req.query;
  if (from) txs = txs.filter(t => new Date(t.transaction_date) >= new Date(from));
  if (to) txs = txs.filter(t => new Date(t.transaction_date) <= new Date(to + 'T23:59:59'));
  if (medicine) txs = txs.filter(t => (t.medicine_name || '').toLowerCase().includes(medicine.toLowerCase()));
  const total = txs.length;
  res.json({ data: txs.slice(offset, offset + limit), total, page, limit });
}));

module.exports = router;
