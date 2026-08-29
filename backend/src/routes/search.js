const express = require('express');
const router = express.Router();
const db = require('../db');
const { authenticate } = require('../middleware/auth');
const { asyncHandler } = require('../utils/helpers');

router.use(authenticate);

// GET /api/search?q=... — global search across medicines, batches, invoices
router.get('/', asyncHandler(async (req, res) => {
  const q = (req.query.q || '').toLowerCase();
  if (!q) return res.json({ medicines: [], batches: [], sales: [] });

  const medicines = (await db.list('medicines')).filter(m =>
    m.medicine_name.toLowerCase().includes(q) || (m.generic_name || '').toLowerCase().includes(q) ||
    (m.sku || '').toLowerCase().includes(q) || (m.barcode || '').toLowerCase().includes(q)
  ).slice(0, 15);

  const batches = (await db.list('batches')).filter(b =>
    b.batch_number.toLowerCase().includes(q)
  ).slice(0, 15);

  const sales = (await db.list('sales')).filter(s =>
    s.invoice_number.toLowerCase().includes(q) || (s.patient_name || '').toLowerCase().includes(q)
  ).slice(0, 15);

  res.json({ q, medicines: medicines.map(m => ({ id: m.id, medicine_name: m.medicine_name, generic_name: m.generic_name, category: m.category })), batches: batches.map(b => ({ id: b.id, batch_number: b.batch_number, medicine_id: b.medicine_id, expiry_date: b.expiry_date })), sales: sales.map(s => ({ id: s.id, invoice_number: s.invoice_number, patient_name: s.patient_name, net_amount: s.net_amount, invoice_date: s.invoice_date })) });
}));

module.exports = router;
