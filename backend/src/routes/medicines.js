const express = require('express');
const router = express.Router();
const db = require('../db');
const stockService = require('../services/stockService');
const { authenticate, authorize } = require('../middleware/auth');
const { asyncHandler, paginate } = require('../utils/helpers');

router.use(authenticate);

// GET /api/medicines — list with pagination & filters (search, category, status)
router.get('/', asyncHandler(async (req, res) => {
  const { page, limit, offset } = paginate(req.query);
  let medicines = await db.list('medicines', { orderBy: ['medicine_name', 'asc'] });

  const { search, category, status } = req.query;
  if (search) {
    const s = search.toLowerCase();
    medicines = medicines.filter(m =>
      m.medicine_name.toLowerCase().includes(s) ||
      (m.generic_name && m.generic_name.toLowerCase().includes(s)) ||
      (m.sku && m.sku.toLowerCase().includes(s)) ||
      (m.barcode && m.barcode.toLowerCase().includes(s))
    );
  }
  if (category) medicines = medicines.filter(m => m.category === category);
  if (status) medicines = medicines.filter(m => m.status === status);

  // attach aggregate stock per medicine
  const enriched = [];
  for (const m of medicines) {
    const batches = await db.where('batches', { medicine_id: m.id });
    const totalAvailable = batches.reduce((s, b) => s + (b.quantity_available || 0), 0);
    const totalBatches = batches.length;
    enriched.push({ ...m, total_available: totalAvailable, total_batches: totalBatches });
  }

  const total = enriched.length;
  const rows = enriched.slice(offset, offset + limit);
  res.json({ data: rows, total, page, limit });
}));

// GET /api/medicines/:id — single medicine with its batches
router.get('/:id', asyncHandler(async (req, res) => {
  const id = parseInt(req.params.id, 10);
  const med = await db.find('medicines', id);
  if (!med) return res.status(404).json({ error: 'Medicine not found' });
  let batches = await db.where('batches', { medicine_id: id });
  batches = batches.map(b => {
    const exp = new Date(b.expiry_date);
    const days = Math.floor((exp - new Date()) / 86400000);
    return { ...b, days_to_expiry: days };
  });
  res.json({ ...med, batches });
}));

// POST /api/medicines — create (optionally with an opening batch / stock)
router.post('/', authorize('Admin', 'Pharmacist'), asyncHandler(async (req, res) => {
  const fields = ['medicine_name','generic_name','category','dosage_form','manufacturer','hsn_code','gst_rate','storage_requirements','barcode','sku','reorder_level','status'];
  const data = {};
  for (const f of fields) if (req.body[f] !== undefined) data[f] = req.body[f];
  if (!data.medicine_name) return res.status(400).json({ error: 'medicine_name is required' });
  data.status = data.status || 'Active';
  data.gst_rate = data.gst_rate || 0;
  data.reorder_level = data.reorder_level || 0;

  // Optional initial stock — create medicine + first batch in one request
  const b = req.body.batch || {};
  const wantsBatch = !!(b && (b.batch_number || b.expiry_date || b.quantity || b.purchase_price || b.selling_price || b.supplier_name));
  if (wantsBatch && (!b.batch_number || !b.expiry_date || !b.quantity)) {
    return res.status(400).json({ error: 'Initial stock requires batch_number, expiry_date and quantity (quantity in pieces)' });
  }

  const med = await db.insert('medicines', data);

  let batch = null;
  if (wantsBatch) {
    const qty = parseInt(b.quantity, 10);
    if (!qty || qty < 1) return res.status(400).json({ error: 'quantity must be at least 1' });
    batch = await stockService.receiveStock({
      medicine_id: med.id,
      batch_number: b.batch_number,
      manufacturing_date: b.manufacturing_date || null,
      expiry_date: b.expiry_date,
      purchase_price: Number(b.purchase_price) || 0,
      selling_price: Number(b.selling_price) || 0,
      quantity_received: qty,
      quantity_available: qty,
      supplier_name: b.supplier_name || '',
      supplier_contact: b.supplier_contact || '',
      purchase_invoice_no: b.purchase_invoice_no || '',
      shelf_location: b.shelf_location || '',
    }, req.user, req.clientIp);
  }

  res.status(201).json({ ...med, batch });
}));

// PUT /api/medicines/:id — update
router.put('/:id', authorize('Admin', 'Pharmacist'), asyncHandler(async (req, res) => {
  const id = parseInt(req.params.id, 10);
  const existing = await db.find('medicines', id);
  if (!existing) return res.status(404).json({ error: 'Medicine not found' });
  const fields = ['medicine_name','generic_name','category','dosage_form','manufacturer','hsn_code','gst_rate','storage_requirements','barcode','sku','reorder_level','status'];
  const data = {};
  for (const f of fields) if (req.body[f] !== undefined) data[f] = req.body[f];
  const med = await db.update('medicines', id, data);
  res.json(med);
}));

// DELETE /api/medicines/:id — soft delete (mark Discontinued)
router.delete('/:id', authorize('Admin'), asyncHandler(async (req, res) => {
  const id = parseInt(req.params.id, 10);
  const existing = await db.find('medicines', id);
  if (!existing) return res.status(404).json({ error: 'Medicine not found' });
  await db.update('medicines', id, { status: 'Discontinued' });
  res.json({ ok: true });
}));

module.exports = router;
