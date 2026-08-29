const express = require('express');
const router = express.Router();
const db = require('../db');
const stockService = require('../services/stockService');
const { authenticate, authorize } = require('../middleware/auth');
const { asyncHandler, paginate } = require('../utils/helpers');

router.use(authenticate);

// GET /api/batches — list with filters (medicine_id, batch_number, expiring, expired, status)
router.get('/', asyncHandler(async (req, res) => {
  const { page, limit, offset } = paginate(req.query);
  let batches = await db.list('batches', { orderBy: ['expiry_date', 'asc'] });

  const { medicine_id, batch_number, status, expiring, expired } = req.query;
  if (medicine_id) batches = batches.filter(b => b.medicine_id === parseInt(medicine_id, 10));
  if (batch_number) batches = batches.filter(b => b.batch_number.toLowerCase().includes(batch_number.toLowerCase()));
  if (status) batches = batches.filter(b => b.status === status);

  if (expired === 'true') batches = batches.filter(b => stockService.isExpired(b));
  if (expiring && expiring === 'true') batches = batches.filter(b => {
    const d = stockService.daysToExpiry(b);
    return d !== null && d >= 0 && d <= 180;
  });

  // enrich with medicine name + days to expiry
  const enriched = [];
  for (const b of batches) {
    const med = b.medicine_id ? await db.find('medicines', b.medicine_id) : null;
    enriched.push({
      ...b,
      medicine_name: med ? med.medicine_name : '',
      days_to_expiry: stockService.daysToExpiry(b),
      expired: stockService.isExpired(b),
    });
  }
  const total = enriched.length;
  res.json({ data: enriched.slice(offset, offset + limit), total, page, limit });
}));

// GET /api/batches/:id
router.get('/:id', asyncHandler(async (req, res) => {
  const batch = await stockService.getBatch(parseInt(req.params.id, 10));
  if (!batch) return res.status(404).json({ error: 'Batch not found' });
  const med = batch.medicine_id ? await db.find('medicines', batch.medicine_id) : null;
  const movement = await db.where('transactions', { batch_id: batch.id });
  res.json({ ...batch, medicine_name: med ? med.medicine_name : '', days_to_expiry: stockService.daysToExpiry(batch), movement });
}));

// POST /api/batches — add new batch (goods receipt)
router.post('/', authorize('Admin', 'Pharmacist'), asyncHandler(async (req, res) => {
  const { medicine_id, batch_number, expiry_date, quantity_received } = req.body;
  if (!medicine_id || !batch_number || !expiry_date) {
    return res.status(400).json({ error: 'medicine_id, batch_number and expiry_date are required' });
  }
  const med = await db.find('medicines', parseInt(medicine_id, 10));
  if (!med) return res.status(404).json({ error: 'Medicine not found' });
  const existing = (await db.where('batches', { medicine_id: parseInt(medicine_id, 10), batch_number }))[0];
  if (existing) return res.status(400).json({ error: `Batch ${batch_number} already exists for this medicine` });

  const data = {
    medicine_id: parseInt(medicine_id, 10),
    batch_number,
    manufacturing_date: req.body.manufacturing_date || null,
    expiry_date,
    purchase_price: req.body.purchase_price || 0,
    selling_price: req.body.selling_price || 0,
    quantity_received: parseInt(quantity_received || '0', 10),
    quantity_available: parseInt(quantity_received || '0', 10),
    quantity_reserved: 0,
    supplier_name: req.body.supplier_name || '',
    supplier_contact: req.body.supplier_contact || '',
    purchase_invoice_no: req.body.purchase_invoice_no || '',
    purchase_date: req.body.purchase_date || null,
    shelf_location: req.body.shelf_location || '',
    status: 'Active',
  };
  const batch = await db.insert('batches', data);
  await stockService.logTransaction({
    transaction_type: 'Purchase', medicine_id: data.medicine_id, batch_id: batch.id,
    medicine_name: med.medicine_name, batch_number, quantity_changed: data.quantity_received,
    previous_quantity: 0, new_quantity: data.quantity_received,
    user_id: req.user.id, user_name: req.user.username, reason: 'Manual batch entry',
    reference_document: data.purchase_invoice_no, ip_address: req.clientIp,
  });
  await stockService.refreshBatchStatus(batch);
  res.status(201).json(batch);
}));

// PUT /api/batches/:id
router.put('/:id', authorize('Admin', 'Pharmacist'), asyncHandler(async (req, res) => {
  const id = parseInt(req.params.id, 10);
  const existing = await db.find('batches', id);
  if (!existing) return res.status(404).json({ error: 'Batch not found' });
  const fields = ['manufacturing_date','expiry_date','purchase_price','selling_price','supplier_name','supplier_contact','purchase_invoice_no','purchase_date','shelf_location'];
  const data = {};
  for (const f of fields) if (req.body[f] !== undefined) data[f] = req.body[f];
  const batch = await db.update('batches', id, data);
  if (data.expiry_date) await stockService.refreshBatchStatus(batch);
  res.json(batch);
}));

// DELETE /api/batches/:id
router.delete('/:id', authorize('Admin'), asyncHandler(async (req, res) => {
  const existing = await db.find('batches', parseInt(req.params.id, 10));
  if (!existing) return res.status(404).json({ error: 'Batch not found' });
  await db.remove('batches', existing.id);
  res.json({ ok: true });
}));

module.exports = router;
