const express = require('express');
const router = express.Router();
const db = require('../db');
const stockService = require('../services/stockService');
const { authenticate } = require('../middleware/auth');
const { asyncHandler } = require('../utils/helpers');
const XLSX = require('xlsx');

router.use(authenticate);

async function withMedName(b) {
  const med = b.medicine_id ? await db.find('medicines', b.medicine_id) : null;
  return { ...b, medicine_name: med ? med.medicine_name : '', days_to_expiry: stockService.daysToExpiry(b) };
}

// GET /api/reports/stock — current stock (all meds with available qty) [+export=xlsx]
router.get('/stock', asyncHandler(async (req, res) => {
  const medicines = await db.list('medicines', { orderBy: ['medicine_name', 'asc'] });
  const out = [];
  for (const m of medicines) {
    const batches = await db.where('batches', { medicine_id: m.id });
    const avail = batches.reduce((s, b) => s + (b.quantity_available || 0), 0);
    out.push({ medicine_name: m.medicine_name, generic_name: m.generic_name, category: m.category, sku: m.sku, total_available: avail, reorder_level: m.reorder_level, total_batches: batches.length });
  }
  if (req.query.export === 'xlsx') return exportExcel(res, 'stock_report', [['Medicine Name','Generic Name','Category','SKU','Available','Reorder Level','Batches'], ...out.map(o => [o.medicine_name,o.generic_name,o.category,o.sku,o.total_available,o.reorder_level,o.total_batches])]);
  res.json({ data: out });
}));

// GET /api/reports/batch — batch-wise stock
router.get('/batch', asyncHandler(async (req, res) => {
  const batches = await db.list('batches', { orderBy: ['expiry_date', 'asc'] });
  const out = [];
  for (const b of batches) out.push(await withMedName(b));
  if (req.query.export === 'xlsx') return exportExcel(res, 'batch_report', [['Medicine','Batch','Mfg','Expiry','Purchase Price','Selling Price','Available','Reserved','Supplier','Location','Status'], ...out.map(b => [b.medicine_name,b.batch_number,b.manufacturing_date,b.expiry_date,b.purchase_price,b.selling_price,b.quantity_available,b.quantity_reserved,b.supplier_name,b.shelf_location,b.status])]);
  res.json({ data: out });
}));

// GET /api/reports/expiry — near expiry / expired (days=30/60/90/180, expired=true)
router.get('/expiry', asyncHandler(async (req, res) => {
  const days = parseInt(req.query.days || '180', 10);
  const onlyExpired = req.query.expired === 'true';
  const batches = await db.list('batches');
  const out = [];
  for (const b of batches) {
    if (onlyExpired) { if (stockService.isExpired(b)) out.push(await withMedName(b)); }
    else {
      const d = stockService.daysToExpiry(b);
      if (d !== null && d >= 0 && d <= days) out.push(await withMedName(b));
    }
  }
  out.sort((a, b) => (a.days_to_expiry ?? 9999) - (b.days_to_expiry ?? 9999));
  res.json({ data: out });
}));

// GET /api/reports/valuation
router.get('/valuation', asyncHandler(async (req, res) => {
  const batches = await db.list('batches');
  const meds = await db.list('medicines');
  const mm = {}; for (const m of meds) mm[m.id] = m;
  let cost = 0, mrp = 0;
  const rows = [];
  for (const b of batches) {
    const av = b.quantity_available || 0;
    const c = av * (b.purchase_price || 0), s = av * (b.selling_price || 0);
    cost += c; mrp += s;
    rows.push({ medicine_name: mm[b.medicine_id] ? mm[b.medicine_id].medicine_name : '', batch_number: b.batch_number, qty: av, cost_value: c, mrp_value: s });
  }
  res.json({ cost_value: cost, mrp_value: mrp, rows });
}));

// GET /api/reports/sales — daily/weekly/monthly/yearly
router.get('/sales', asyncHandler(async (req, res) => {
  const period = req.query.period || 'daily';
  const from = req.query.from, to = req.query.to;
  let sales = await db.list('sales');
  sales = sales.filter(s => s.status === 'Completed');
  if (from) sales = sales.filter(s => new Date(s.invoice_date) >= new Date(from));
  if (to) sales = sales.filter(s => new Date(s.invoice_date) <= new Date(to + 'T23:59:59'));

  const bucket = {};
  for (const s of sales) {
    const d = new Date(s.invoice_date);
    let key;
    if (period === 'daily') key = d.toISOString().slice(0, 10);
    else if (period === 'monthly') key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    else if (period === 'yearly') key = String(d.getFullYear());
    else { // weekly
      const week = Math.ceil((d.getDate() + (1 - d.getDay())) / 7);
      key = `${d.getFullYear()}-W${week}`;
    }
    bucket[key] = bucket[key] || { period: key, sales: 0, revenue: 0, gst: 0, items: 0 };
    bucket[key].sales++;
    bucket[key].revenue += Number(s.net_amount || 0);
    bucket[key].gst += Number(s.gst_amount || 0);
  }
  const rows = Object.values(bucket);
  const totals = rows.reduce((a, r) => ({ sales: a.sales + r.sales, revenue: a.revenue + r.revenue, gst: a.gst + r.gst, items: a.items + r.items }), { sales: 0, revenue: 0, gst: 0, items: 0 });
  res.json({ data: rows, totals, count: sales.length });
}));

// Fast moving (top N by sales volume)
router.get('/fast-moving', asyncHandler(async (req, res) => {
  const top = parseInt(req.query.top || '50', 10);
  const allItems = await db.list('sale_items');
  const agg = {};
  for (const it of allItems) {
    agg[it.medicine_name] = agg[it.medicine_name] || { medicine_name: it.medicine_name, medicine_id: it.medicine_id, units: 0, revenue: 0 };
    agg[it.medicine_name].units += it.quantity;
    agg[it.medicine_name].revenue += Number(it.total_amount || 0);
  }
  const rows = Object.values(agg).sort((a, b) => b.units - a.units).slice(0, top);
  res.json({ data: rows });
}));

// Slow moving / dead stock (no sales in last N days)
router.get('/slow-moving', asyncHandler(async (req, res) => {
  const days = parseInt(req.query.days || '90', 10);
  const cutoff = new Date(Date.now() - days * 86400000).toISOString();
  const salesItems = await db.list('sale_items');
  const sales = await db.list('sales');
  const salesById = {};
  for (const s of sales) salesById[s.id] = s;
  const recentSales = salesItems.filter(it => { const s = salesById[it.sale_id]; return s && new Date(s.invoice_date) >= new Date(cutoff); });
  const soldIds = new Set(recentSales.map(it => it.medicine_id));
  const meds = await db.list('medicines');
  const out = [];
  for (const m of meds) {
    const batches = await db.where('batches', { medicine_id: m.id });
    const avail = batches.reduce((s, b) => s + (b.quantity_available || 0), 0);
    if (avail > 0 && !soldIds.has(m.id)) out.push({ ...m, total_available: avail, last_sale: '90+ days' });
  }
  res.json({ data: out });
}));

// Audit trail
router.get('/audit-trail', asyncHandler(async (req, res) => {
  const { from, to, type, batch_id, medicine } = req.query;
  let txs = await db.list('transactions', { orderBy: ['id', 'desc'] });
  if (from) txs = txs.filter(t => new Date(t.transaction_date) >= new Date(from));
  if (to) txs = txs.filter(t => new Date(t.transaction_date) <= new Date(to + 'T23:59:59'));
  if (type) txs = txs.filter(t => t.transaction_type === type);
  if (batch_id) txs = txs.filter(t => t.batch_id === parseInt(batch_id, 10));
  if (medicine) txs = txs.filter(t => (t.medicine_name || '').toLowerCase().includes(medicine.toLowerCase()));
  if (req.query.export === 'xlsx') return exportExcel(res, 'audit_trail', [['Time','Type','Medicine','Batch','Qty','Prev','New','User','Reason','Reference','IP'], ...txs.map(t => [new Date(t.transaction_date).toLocaleString(), t.transaction_type, t.medicine_name, t.batch_number, t.quantity_changed, t.previous_quantity, t.new_quantity, t.user_name, t.reason, t.reference_document, t.ip_address])]);
  res.json({ data: txs });
}));

// User activity log
router.get('/user-activity', asyncHandler(async (req, res) => {
  let txs = await db.list('transactions', { orderBy: ['id', 'desc'] });
  const out = [];
  for (const t of txs) {
    out.push({ transaction_date: t.transaction_date, transaction_type: t.transaction_type, user_name: t.user_name, user_id: t.user_id, medicine_name: t.medicine_name, reference_document: t.reference_document, reason: t.reason });
  }
  res.json({ data: out });
}));

// Profit margin
router.get('/profit', asyncHandler(async (req, res) => {
  const items = await db.list('sale_items');
  const agg = {};
  for (const it of items) {
    const batch = await db.find('batches', it.batch_id);
    agg[it.medicine_name] = agg[it.medicine_name] || { medicine_name: it.medicine_name, units: 0, revenue: 0, cost: 0 };
    agg[it.medicine_name].units += it.quantity;
    agg[it.medicine_name].revenue += Number(it.total_amount || 0);
    agg[it.medicine_name].cost += (it.quantity || 0) * (batch ? (batch.purchase_price || 0) : 0);
  }
  const rows = Object.values(agg).map(m => ({ ...m, profit: (m.revenue - m.cost).toFixed(2), margin_pct: m.revenue ? (((m.revenue - m.cost) / m.revenue) * 100).toFixed(2) : 0 }));
  res.json({ data: rows });
}));

// Supplier performance
router.get('/supplier-performance', asyncHandler(async (req, res) => {
  const suppliers = await db.list('suppliers');
  const batches = await db.list('batches');
  const out = suppliers.map(s => {
    const b = batches.filter(x => x.supplier_name === s.supplier_name);
    return { supplier_name: s.supplier_name, total_batches: b.length, total_units: b.reduce((a, x) => a + (x.quantity_received || 0), 0), total_value: b.reduce((a, x) => a + (x.quantity_received || 0) * (x.purchase_price || 0), 0) };
  });
  res.json({ data: out });
}));

// Adjustment history
router.get('/adjustments', asyncHandler(async (req, res) => {
  let txs = await db.list('transactions');
  txs = txs.filter(t => t.transaction_type === 'Adjustment' || t.transaction_type === 'Transfer' || t.transaction_type === 'Expiry');
  res.json({ data: txs });
}));

function exportExcel(res, name, aoa) {
  const ws = XLSX.utils.aoa_to_sheet(aoa);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Report');
  const buf = XLSX.write(wb, { bookType: 'xlsx', type: 'buffer' });
  res.setHeader('Content-Disposition', `attachment; filename="${name}.xlsx"`);
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.send(buf);
}

module.exports = router;
