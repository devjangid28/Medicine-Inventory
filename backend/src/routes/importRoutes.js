const express = require('express');
const router = express.Router();
const multer = require('multer');
const XLSX = require('xlsx');
const db = require('../db');
const stockService = require('../services/stockService');
const { authenticate, authorize } = require('../middleware/auth');
const { asyncHandler } = require('../utils/helpers');

const upload = multer({ storage: multer.memoryStorage() });
router.use(authenticate);

const HEADERS = [
  'Medicine Name', 'Generic Name', 'Category', 'Dosage', 'Manufacturer',
  'Batch Number', 'Mfg Date', 'Expiry Date', 'Purchase Price', 'Selling Price',
  'Quantity', 'Supplier', 'Invoice No', 'Purchase Date', 'Shelf Location',
];

const MAP = {
  'Medicine Name': 'medicine_name', 'Generic Name': 'generic_name', 'Category': 'category',
  'Dosage': 'dosage_form', 'Manufacturer': 'manufacturer', 'Batch Number': 'batch_number',
  'Mfg Date': 'manufacturing_date', 'Expiry Date': 'expiry_date',
  'Purchase Price': 'purchase_price', 'Selling Price': 'selling_price',
  'Quantity': 'qty', 'Supplier': 'supplier_name', 'Supplier Contact': 'supplier_contact',
  'Invoice No': 'purchase_invoice_no', 'Purchase Date': 'purchase_date',
  'Shelf Location': 'shelf_location',
};

// Date parsing accepting DD/MM/YYYY, DD-MM-YYYY, and ISO
function parseDate(str) {
  if (str == null || str === '') return null;
  if (str instanceof Date && !isNaN(str)) return str.toISOString().slice(0, 10);
  let s = String(str).trim();
  let m = s.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/);
  if (m) {
    const d = new Date(`${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`);
    return isNaN(d) ? null : d.toISOString().slice(0, 10);
  }
  m = s.match(/^(\d{4})[\/\-](\d{1,2})[\/\-](\d{1,2})$/);
  if (m) {
    const d = new Date(`${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`);
    return isNaN(d) ? null : d.toISOString().slice(0, 10);
  }
  const d = new Date(s);
  return isNaN(d) ? null : d.toISOString().slice(0, 10);
}

// GET /api/import/template — download Excel template
router.get('/template', asyncHandler(async (req, res) => {
  const ws = XLSX.utils.aoa_to_sheet([HEADERS, ['Paracetamol 500', 'Paracetamol', 'Tablet', '500mg', 'Sun Pharma', 'BAT-1001', '01/01/2024', '01/01/2027', '10.50', '15.00', 100, 'MedSupply Co', 'INV-001', '15/06/2025', 'Shelf A1']]);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Medicines');
  const buf = XLSX.write(wb, { bookType: 'xlsx', type: 'buffer' });
  res.setHeader('Content-Disposition', 'attachment; filename="pharmacy_import_template.xlsx"');
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.send(buf);
}));

// Validate a row, return {row, errors:[]}
function validateRow(raw) {
  const errors = [];
  const row = {};
  for (const h of HEADERS) {
    row[MAP[h]] = raw[h] !== undefined ? String(raw[h]).trim() : '';
  }
  row.qty = raw['Quantity'];
  row.purchase_price = raw['Purchase Price'];
  row.selling_price = raw['Selling Price'];

  if (!row.medicine_name) errors.push('Medicine Name is required');
  if (!row.batch_number) errors.push('Batch Number is required');
  if (!raw['Expiry Date']) errors.push('Expiry Date is required');
  if (row.qty === '' || row.qty == null || isNaN(Number(row.qty))) errors.push('Quantity must be a number');
  else if (Number(row.qty) < 0) errors.push('Quantity cannot be negative');

  // prices
  const priceFields = ['purchase_price', 'selling_price'];
  for (const pf of priceFields) {
    if (row[pf] !== '' && row[pf] != null && isNaN(Number(row[pf]))) errors.push(`${pf} must be numeric`);
  }
  // dates
  const exp = parseDate(raw['Expiry Date']);
  if (!exp) errors.push('Expiry Date invalid (use DD/MM/YYYY)');
  else row.expiry_date = exp;
  const mfg = parseDate(raw['Mfg Date']);
  row.manufacturing_date = mfg;
  const pdate = parseDate(raw['Purchase Date']);
  row.purchase_date = pdate;

  if (exp && new Date(exp) < new Date(new Date().toISOString().slice(0, 10))) {
    errors.push(`Batch already expired (${exp})`);
  }
  return { row, errors };
}

// POST /api/import/excel — upload & process (with preview option)
router.post('/excel', upload.single('file'), asyncHandler(async (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'No file uploaded' });
  const book = XLSX.read(req.file.buffer, { type: 'buffer' });
  const sheet = book.Sheets[book.SheetNames[0]];
  const data = XLSX.utils.sheet_to_json(sheet, { defval: '' });

  // header validation / column mapping
  const mapMode = req.body.mode || 'preview'; // 'preview' | 'commit'
  const updated = req.body.update === 'true';
  const validated = [];
  let rowNum = 0;
  for (const d of data) {
    rowNum++;
    const { row, errors } = validateRow(d);
    validated.push({ row_number: rowNum + 1, ...row, errors, valid: errors.length === 0 });
  }
  const validRows = validated.filter(v => v.valid);
  const invalidRows = validated.filter(v => !v.valid);

  if (mapMode !== 'commit') {
    return res.json({ mode: 'preview', total: validated.length, valid: validRows.length, invalid: invalidRows.length, rows: validated });
  }

  const seen = {};
  let imported = 0, updatedCount = 0, skipped = 0;
  const createdBatches = [];
  for (const v of validRows) {
    const key = `${v.medicine_name}|${v.batch_number}`;
    if (seen[key]) { skipped++; continue; }
    seen[key] = true;

    // find or create medicine
    let med = (await db.where('medicines', { medicine_name: v.medicine_name }))[0];
    if (!med) {
      med = await db.insert('medicines', {
        medicine_name: v.medicine_name, generic_name: v.generic_name || null,
        category: v.category || 'Other', dosage_form: v.dosage_form || null,
        manufacturer: v.manufacturer || null, gst_rate: 0, reorder_level: 0, status: 'Active',
      });
    } else if (updated) {
      await db.update('medicines', med.id, {
        generic_name: v.generic_name || med.generic_name, category: v.category || med.category,
        dosage_form: v.dosage_form || med.dosage_form, manufacturer: v.manufacturer || med.manufacturer,
      });
      updatedCount++;
    }

    const existingBatch = (await db.where('batches', { medicine_id: med.id, batch_number: v.batch_number }))[0];
    if (existingBatch) {
      // add qty to existing batch (merge)
      await stockService.receiveStock({ id: existingBatch.id, quantity_received: Number(v.qty), purchase_invoice_no: v.purchase_invoice_no, reason: 'Excel import update' }, req.user, req.clientIp);
      createdBatches.push({ medicine_name: v.medicine_name, batch_number: v.batch_number, qty: Number(v.qty), action: 'updated-batch' });
    } else {
      const n = await stockService.receiveStock({
        medicine_id: med.id, batch_number: v.batch_number,
        manufacturing_date: v.manufacturing_date, expiry_date: v.expiry_date,
        purchase_price: Number(v.purchase_price || 0), selling_price: Number(v.selling_price || 0),
        quantity_received: Number(v.qty), quantity_available: Number(v.qty),
        supplier_name: v.supplier_name || '', supplier_contact: v.supplier_contact || '',
        purchase_invoice_no: v.purchase_invoice_no || '', purchase_date: v.purchase_date,
        shelf_location: v.shelf_location || '',
      }, req.user, req.clientIp);
      n.__action = 'created';
      createdBatches.push({ medicine_id: n.medicine_id, batch_id: n.id, medicine_name: v.medicine_name, batch_number: v.batch_number, qty: Number(v.qty), action: 'created' });
      imported++;
    }
  }

  res.json({
    mode: 'commit', total: validated.length, imported, updatedCount, invalid: invalidRows.length,
    invalid_rows: invalidRows, summary: createdBatches,
  });
}));

// GET /api/import/status/:jobId — (simplified; synchronous here)
router.get('/status/:jobId', asyncHandler(async (req, res) => {
  res.json({ jobId: req.params.jobId, status: 'complete' });
}));

module.exports = router;
