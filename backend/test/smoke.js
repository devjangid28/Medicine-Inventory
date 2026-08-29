// End-to-end API smoke test. Assumes server running on localhost:5000 with
// the file driver and fresh data.
const base = 'http://localhost:5000/api';

function api(path, { method = 'GET', body, token } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  return fetch(base + path, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  }).then(async r => ({ status: r.status, ok: r.ok, js: r.status !== 204 ? await r.json().catch(() => null) : null }));
}

async function main() {
  const results = [];
  const log = (name, ok, extra = '') => {
    results.push({ name, ok });
    console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}  ${extra}`);
  };

  // 1. Login
  const login = await api('/auth/login', { method: 'POST', body: { username: 'admin', password: 'Admin@123' } });
  log('login admin', login.ok && !!login.js.token);
  const token = login.js ? login.js.token : null;

  // failed login lockout check
  const badLogin = await api('/auth/login', { method: 'POST', body: { username: 'admin', password: 'wrong' } });
  log('bad login rejected', badLogin.status === 400 || badLogin.status === 401);

  // 2. /me
  const me = await api('/auth/me', { token });
  log('auth/me', me.ok, `role=${me.js && me.js.role}`);

  // 3. Create medicine
  const med = await api('/medicines', { method: 'POST', token, body: { medicine_name: 'Paracetamol 500', generic_name: 'Paracetamol', category: 'Tablet', dosage_form: '500mg', manufacturer: 'Sun Pharma', gst_rate: 12, reorder_level: 20, quantity: 0 } });
  log('create medicine', med.ok, `id=${med.js && med.js.id}`);
  const medId = med.js.id;

  // 4. Add batch (purchase)
  const batch = await api('/batches', { method: 'POST', token, body: { medicine_id: medId, batch_number: 'BAT-001', manufacturing_date: '2024-01-01', expiry_date: '2029-01-01', purchase_price: 10, selling_price: 15, quantity_received: 100, supplier_name: 'MedSupply', purchase_invoice_no: 'INV1', shelf_location: 'A1' } });
  log('add batch', batch.ok, `id=${batch.js && batch.js.id}`);
  const batchId = batch.js ? batch.js.id : null;

  // 5. Create second batch (earlier expiry) for FEFO test
  const batch2 = await api('/batches', { method: 'POST', token, body: { medicine_id: medId, batch_number: 'BAT-002', expiry_date: '2027-01-01', purchase_price: 10, selling_price: 15, quantity_received: 50 } });
  log('add batch 2', batch2.ok, `id=${batch2.js && batch2.js.id}`);

  // 6. Create sale (should deduct from BAT-002 first - FEFO)
  const sale = await api('/sales', { method: 'POST', token, body: { items: [{ medicine_id: medId, quantity: 10, price_per_unit: 15, gst_rate: 12 }], payment_mode: 'Cash', patient_name: 'Ravi' } });
  log('create sale', sale.ok, `invoice=${sale.js && sale.js.invoice_number} id=${sale.js && sale.js.id}`);
  const saleId = sale.js ? sale.js.id : null;
  const saleFull = sale.ok ? await api(`/sales/${saleId}`, { token }) : null;
  log('sale has batch', !!(saleFull && saleFull.js && saleFull.js.items && saleFull.js.items[0].batch_id === batch2.js.id), `used batchId=${saleFull && saleFull.js && saleFull.js.items && saleFull.js.items[0].batch_id} expected=${batch2.js && batch2.js.id}`);

  // 7. Verify stock after sale
  const b2after = await api(`/batches/${batch2.js.id}`, { token });
  log('stock deducted FEFO', b2after.ok && b2after.js.quantity_available === 40, `avail=${b2after.js && b2after.js.quantity_available}`);

  // 8. Audit trail
  const audit = await api('/reports/audit-trail', { token });
  log('audit trail entries', audit.ok && audit.js.data.length >= 3, `count=${audit.js && audit.js.data.length}`);

  // 9. Excel import preview
  const XLSX = require('xlsx');
  const aoa = [
    ['Medicine Name','Generic Name','Category','Dosage','Manufacturer','Batch Number','Mfg Date','Expiry Date','Purchase Price','Selling Price','Quantity','Supplier','Invoice No','Purchase Date','Shelf Location'],
    ['Azithromycin 500','Azithromycin','Tablet','500mg','Cipla','AZI-100','01/01/2025','01/01/2028','25','40',30,'MedSupply','INV-IMP1','10/05/2026','B2'],
    ['Badmedic','X','Syrup','', '', 'BAD-1',  '01/01/2025', '01/01/2020', '10','20',-5,'MedSupply','INV-IMP2','10/05/2026','C1'],
  ];
  const ws = XLSX.utils.aoa_to_sheet(aoa);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Sheet1');
  const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
  const fd = new FormData();
  fd.append('file', new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), 'test.xlsx');
  const imp = await fetch(base + '/import/excel', { method: 'POST', headers: { Authorization: `Bearer ${token}` }, body: fd }).then(r => r.json());
  log('import preview', imp.mode === 'preview' && imp.rows.length === 2 && imp.invalid === 1, `valid=${imp.valid} invalid=${imp.invalid}`);

  // commit import
  const fd2 = new FormData();
  fd2.append('file', new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), 'test.xlsx');
  fd2.append('mode', 'commit');
  const imp2 = await fetch(base + '/import/excel', { method: 'POST', headers: { Authorization: `Bearer ${token}` }, body: fd2 }).then(r => r.json());
  log('import commit', imp2.imported === 1, `imported=${imp2.imported}`);

  // 10. Alerts dashboard
  const alerts = await api('/alerts/dashboard', { token });
  log('alerts dashboard', alerts.ok && alerts.js.stats.total_medicines >= 2, `meds=${alerts.js && alerts.js.stats.total_medicines}`);

  // 11. Low stock
  const low = await api('/inventory/low-stock', { token });
  log('low stock', low.ok);

  // 12. Stock adjustment
  const adjust = await api('/inventory/adjust', { method: 'POST', token, body: { batch_id: batchId, quantity: 5, direction: 'subtract', reason: 'Damaged in storage' } });
  log('stock adjustment', adjust.ok, `next=${adjust.js && adjust.js.next}`);

  // 13. Inventory valuation
  const val = await api('/inventory/valuation', { token });
  log('valuation', val.ok && typeof val.js.mrp_value === 'number');

  // 14. Reports
  const stockReport = await api('/reports/stock', { token });
  log('stock report', stockReport.ok);
  const expReport = await api('/reports/expiry', { token });
  log('expiry report', expReport.ok);
  const salesReport = await api('/reports/sales', { token });
  log('sales report', salesReport.ok && salesReport.js.totals.sales === 1, `sales=${salesReport.js && salesReport.js.totals.sales}`);
  const fm = await api('/reports/fast-moving', { token });
  log('fast moving', fm.ok && fm.js.data[0].medicine_name === 'Paracetamol 500');

  // 15. Search
  const search = await api('/search?q=para', { token });
  log('search', search.ok && search.js.medicines.length >= 1);

  // 16. Template download
  const tmpl = await api('/import/template', { token });
  log('template download', tmpl.status === 200);

  // 17. Settings
  const setts = await api('/settings', { token });
  log('settings', setts.ok && setts.js.clinic && setts.js.clinic.name);

  // 18. return
  const ret = await api('/sales/return', { method: 'POST', token, body: { sale_id: saleId, items: [{ sale_item_id: saleFull.js.items[0].id, quantity: 2 }], reason: 'Customer changed mind' } });
  log('process return', ret.ok, `return=${ret.js && ret.js.return_number}`);

  // verify stock restored
  const b2afterReturn = await api(`/batches/${batch2.js.id}`, { token });
  log('stock restored on return', b2afterReturn.ok && b2afterReturn.js.quantity_available === 42, `avail=${b2afterReturn.js && b2afterReturn.js.quantity_available}`);

  // 19. Export backup
  const backup = await api('/settings/backup', { method: 'POST', token });
  log('backup export', backup.status === 200);

  const passed = results.filter(r => r.ok).length;
  console.log(`\n===== ${passed}/${results.length} tests passed =====`);
  process.exit(passed === results.length ? 0 : 1);
}

main().catch(err => { console.error('TEST ERROR', err.message); process.exit(1); });
