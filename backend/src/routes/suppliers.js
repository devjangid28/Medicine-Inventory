const express = require('express');
const router = express.Router();
const db = require('../db');
const { authenticate, authorize } = require('../middleware/auth');
const { asyncHandler, paginate } = require('../utils/helpers');

router.use(authenticate);

// GET /api/suppliers
router.get('/', asyncHandler(async (req, res) => {
  const { page, limit, offset } = paginate(req.query);
  let suppliers = await db.list('suppliers', { orderBy: ['supplier_name', 'asc'] });
  const { search, status } = req.query;
  if (search) {
    const s = search.toLowerCase();
    suppliers = suppliers.filter(x => x.supplier_name.toLowerCase().includes(s) || (x.phone || '').toLowerCase().includes(s) || (x.gst_number || '').toLowerCase().includes(s));
  }
  if (status) suppliers = suppliers.filter(x => x.status === status);
  const total = suppliers.length;
  res.json({ data: suppliers.slice(offset, offset + limit), total, page, limit });
}));

// GET /api/suppliers/:id
router.get('/:id', asyncHandler(async (req, res) => {
  const s = await db.find('suppliers', parseInt(req.params.id, 10));
  if (!s) return res.status(404).json({ error: 'Supplier not found' });
  const batches = await db.where('batches', { supplier_name: s.supplier_name });
  res.json({ ...s, batches: batches.length });
}));

// POST /api/suppliers
router.post('/', authorize('Admin', 'Pharmacist'), asyncHandler(async (req, res) => {
  const fields = ['supplier_name','contact_person','phone','email','address','gst_number','payment_terms','status'];
  const data = {};
  for (const f of fields) if (req.body[f] !== undefined) data[f] = req.body[f];
  if (!data.supplier_name) return res.status(400).json({ error: 'supplier_name required' });
  data.status = data.status || 'Active';
  const s = await db.insert('suppliers', data);
  res.status(201).json(s);
}));

// PUT /api/suppliers/:id
router.put('/:id', authorize('Admin', 'Pharmacist'), asyncHandler(async (req, res) => {
  const id = parseInt(req.params.id, 10);
  if (!await db.find('suppliers', id)) return res.status(404).json({ error: 'Supplier not found' });
  const fields = ['supplier_name','contact_person','phone','email','address','gst_number','payment_terms','status'];
  const data = {};
  for (const f of fields) if (req.body[f] !== undefined) data[f] = req.body[f];
  res.json(await db.update('suppliers', id, data));
}));

// DELETE /api/suppliers/:id
router.delete('/:id', authorize('Admin'), asyncHandler(async (req, res) => {
  const id = parseInt(req.params.id, 10);
  if (!await db.find('suppliers', id)) return res.status(404).json({ error: 'Supplier not found' });
  await db.update('suppliers', id, { status: 'Inactive' });
  res.json({ ok: true });
}));

module.exports = router;
