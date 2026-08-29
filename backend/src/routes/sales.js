const express = require('express');
const router = express.Router();
const db = require('../db');
const salesService = require('../services/salesService');
const { authenticate, authorize } = require('../middleware/auth');
const { asyncHandler, paginate } = require('../utils/helpers');

router.use(authenticate);

// GET /api/sales — list with filters
router.get('/', asyncHandler(async (req, res) => {
  const { page, limit, offset } = paginate(req.query);
  let sales = await db.list('sales', { orderBy: ['id', 'desc'] });
  const { from, to, payment_mode } = req.query;
  if (from) sales = sales.filter(s => new Date(s.invoice_date) >= new Date(from));
  if (to) sales = sales.filter(s => new Date(s.invoice_date) <= new Date(to + 'T23:59:59'));
  if (payment_mode) sales = sales.filter(s => s.payment_mode === payment_mode);
  const total = sales.length;
  res.json({ data: sales.slice(offset, offset + limit), total, page, limit });
}));

// GET /api/sales/:id — sale with items
router.get('/:id', asyncHandler(async (req, res) => {
  const sale = await salesService.getSaleWithItems(req.params.id);
  if (!sale) return res.status(404).json({ error: 'Sale not found' });
  res.json(sale);
}));

// POST /api/sales — create sale / dispense
router.post('/', asyncHandler(async (req, res) => {
  const { items, patient_name, prescription_id, payment_mode, discount } = req.body;
  const sale = await salesService.createSale({
    items, patient_name, prescription_id, payment_mode, discount,
    user: req.user, ip: req.clientIp,
  });
  const { id } = sale;
  const full = await db.find('sales', id);
  res.status(201).json(full);
}));

// POST /api/sales/return — process return
router.post('/return', authorize('Admin', 'Pharmacist'), asyncHandler(async (req, res) => {
  const { sale_id, items, reason } = req.body;
  const ret = await salesService.processReturn({ sale_id, items, reason, user: req.user, ip: req.clientIp });
  res.status(201).json(ret);
}));

module.exports = router;
