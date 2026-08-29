// Sample data seeder for testing.
// Run: node src/db/seedSample.js  (with server stopped or against the store file)
const store = require('./store');
const db = require('../db');
const stockService = require('../services/stockService');
require('dotenv').config();

store.load();
store.defaultSettings();

const MEDICINES = [
  { name: 'Paracetamol 500', generic: 'Paracetamol', category: 'Tablet', dosage: '500mg', mfr: 'Sun Pharma', sku: 'PAR500', barcode: '8901001', gst: 12, reorder: 50, storage: 'Room Temp' },
  { name: 'Amoxicillin 250', generic: 'Amoxicillin', category: 'Capsule', dosage: '250mg', mfr: 'Cipla', sku: 'AMX250', barcode: '8901002', gst: 12, reorder: 30, storage: 'Room Temp' },
  { name: 'Cough Syrup 100ml', generic: 'Dextromethorphan', category: 'Syrup', dosage: '100ml', mfr: 'Abbott', sku: 'CSY100', barcode: '8901003', gst: 18, reorder: 40, storage: 'Room Temp' },
  { name: 'Insulin Glargine', generic: 'Insulin', category: 'Injection', dosage: '10ml', mfr: 'Sanofi', sku: 'INS10', barcode: '8901004', gst: 12, reorder: 10, storage: 'Refrigerated' },
  { name: 'Vitamin D3 60K', generic: 'Cholecalciferol', category: 'Capsule', dosage: '60K IU', mfr: 'Zydus', sku: 'VD36K', barcode: '8901005', gst: 18, reorder: 25, storage: 'Room Temp' },
  { name: 'Cetirizine 10', generic: 'Cetirizine', category: 'Tablet', dosage: '10mg', mfr: 'Dr Reddy', sku: 'CET10', barcode: '8901006', gst: 12, reorder: 60, storage: 'Room Temp' },
  { name: 'Omeprazole 20', generic: 'Omeprazole', category: 'Capsule', dosage: '20mg', mfr: 'GSK', sku: 'OME20', barcode: '8901007', gst: 12, reorder: 45, storage: 'Room Temp' },
  { name: 'Amoxiclav 625', generic: 'Amoxicillin+Clavulanate', category: 'Tablet', dosage: '625mg', mfr: 'Cipla', sku: 'AMC625', barcode: '8901008', gst: 12, reorder: 35, storage: 'Room Temp' },
  { name: 'Prednisolone 10', generic: 'Prednisolone', category: 'Tablet', dosage: '10mg', mfr: 'Sun Pharma', sku: 'PRE10', barcode: '8901009', gst: 12, reorder: 20, storage: 'Room Temp' },
  { name: 'Salbutamol Inhaler', generic: 'Salbutamol', category: 'Inhaler', dosage: '200 dose', mfr: 'Cipla', sku: 'SALINH', barcode: '8901010', gst: 18, reorder: 15, storage: 'Room Temp' },
];

const SUPPLIERS = [
  { supplier_name: 'MedSupply Co', contact_person: 'Ramesh', phone: '9876500001', email: 'sales@medsupply.com', address: 'Mumbai', gst_number: '27AAPC0001', payment_terms: 'Net 30' },
  { supplier_name: 'PharmaWorld', contact_person: 'Priya', phone: '9876500002', email: 'orders@pharmaworld.in', address: 'Delhi', gst_number: '07BAPJ0002', payment_terms: 'Net 45' },
  { supplier_name: 'HealthLine Distributors', contact_person: 'Arun', phone: '9876500003', email: 'contact@healthline.com', address: 'Chennai', gst_number: '33ABCX0003', payment_terms: 'Cash' },
];

// helper to compute a future date offset in days from today
function dateOffset(days) { const d = new Date(); d.setDate(d.getDate() + days); return d.toISOString().slice(0, 10); }

async function run() {
  console.log('Clearing existing data…');
  const tables = ['medicines', 'batches', 'suppliers', 'purchase_orders', 'purchase_order_items', 'sales', 'sale_items', 'transactions', 'returns', 'return_items', 'notifications'];
  for (const t of tables) {
    const rows = store.table(t).slice();
    for (const r of rows) store.remove(t, r.id);
  }

  // Ensure admin exists
  const authService = require('../services/authService');
  const adminExists = (await db.where('users', { username: 'admin' }))[0];
  if (!adminExists) {
    await db.insert('users', {
      username: 'admin', password_hash: authService.hashPassword('Admin@123'), email: 'admin@clinic.com',
      role: 'Admin', status: 'Active', failed_attempts: 0, locked_until: null, last_login: null,
    });
  }

  console.log('Seeding suppliers…');
  const supplierIds = [];
  for (const s of SUPPLIERS) supplierIds.push((await db.insert('suppliers', { ...s, status: 'Active' })).id);

  console.log('Seeding medicines & batches…');
  const medIds = [];
  for (const m of MEDICINES) {
    const med = await db.insert('medicines', {
      medicine_name: m.name, generic_name: m.generic, category: m.category, dosage_form: m.dosage,
      manufacturer: m.mfr, hsn_code: '30049099', gst_rate: m.gst, storage_requirements: m.storage,
      barcode: m.barcode, sku: m.sku, reorder_level: m.reorder, status: 'Active',
    });
    medIds.push(med.id);
    // two batches each with varying expiry
    const supplier = SUPPLIERS[Math.floor(Math.random() * SUPPLIERS.length)];
    const qty = 50 + Math.floor(Math.random() * 150);
    const expDays = 30 + Math.floor(Math.random() * 360);
    const cost = 5 + Math.floor(Math.random() * 30);
    const mrp = cost * 1.5;
    const batch = await db.insert('batches', {
      medicine_id: med.id, batch_number: `${m.sku}-B1`, manufacturing_date: dateOffset(-300),
      expiry_date: dateOffset(expDays), purchase_price: cost, selling_price: Math.round(mrp * 100) / 100,
      quantity_received: qty, quantity_available: qty - Math.floor(Math.random() * 10), quantity_reserved: 0,
      supplier_name: supplier.supplier_name, supplier_contact: supplier.phone,
      purchase_invoice_no: `INV-${1000 + med.id}`, purchase_date: dateOffset(-30), shelf_location: 'Shelf A', status: 'Active',
    });
    // log purchase transaction
    await db.insert('transactions', {
      transaction_type: 'Purchase', medicine_id: med.id, batch_id: batch.id, medicine_name: m.name,
      batch_number: batch.batch_number, quantity_changed: batch.quantity_received, previous_quantity: 0,
      new_quantity: batch.quantity_received, transaction_date: new Date().toISOString(),
      user_id: 1, user_name: 'admin', reason: 'Initial stock seed', reference_document: batch.purchase_invoice_no, ip_address: '',
    });
  }

  console.log('Seeding sample sales…');
  const admin = (await db.where('users', { username: 'admin' }))[0];
  for (let i = 0; i < 8; i++) {
    const randomMed = MEDICINES[Math.floor(Math.random() * MEDICINES.length)];
    const med = (await db.where('medicines', { medicine_name: randomMed.name }))[0];
    const batch = (await db.where('batches', { medicine_id: med.id }))[0];
    if (!batch || (batch.quantity_available || 0) < 1) continue;
    const qty = 1 + Math.floor(Math.random() * 3);
    const sale = await db.insert('sales', {
      invoice_number: `INV-${new Date().getFullYear()}-${String(10001 + i).padStart(4, '0')}`,
      invoice_date: new Date(Date.now() - i * 86400000).toISOString(),
      patient_name: `Patient ${i + 1}`, prescription_id: `RX-${1000 + i}`, total_amount: 0, gst_amount: 0, discount: 0,
      net_amount: 0, payment_mode: ['Cash', 'UPI', 'Card'][i % 3], user_id: admin.id, status: 'Completed',
    });
    const price = batch.selling_price || 10; const gst = med.gst_rate || 0;
    const gstAmt = (price * gst) / 100; const lineTotal = (price + gstAmt) * qty;
    await db.insert('sale_items', {
      sale_id: sale.id, medicine_id: med.id, batch_id: batch.id, medicine_name: med.medicine_name,
      batch_number: batch.batch_number, quantity: qty, price_per_unit: price, gst_rate: gst, gst_amount: gstAmt * qty, total_amount: lineTotal,
    });
    await db.update('sales', sale.id, { total_amount: lineTotal.toFixed(2), gst_amount: (gstAmt * qty).toFixed(2), net_amount: lineTotal.toFixed(2) });
    await db.update('batches', batch.id, { quantity_available: (batch.quantity_available || 0) - qty });
    await db.insert('transactions', {
      transaction_type: 'Sale', medicine_id: med.id, batch_id: batch.id, medicine_name: med.medicine_name,
      batch_number: batch.batch_number, quantity_changed: -qty, previous_quantity: batch.quantity_available,
      new_quantity: (batch.quantity_available || 0) - qty, transaction_date: new Date(Date.now() - i * 86400000).toISOString(),
      user_id: admin.id, user_name: 'admin', reason: 'Dispensed', reference_document: sale.invoice_number, ip_address: '',
    });
  }

  // notification
  await db.insert('notifications', { type: 'welcome', message: `Welcome! ${MEDICINES.length} medicines seeded for testing.`, is_read: false, created_at: new Date().toISOString() });

  console.log('Sample data seeded successfully.');
  console.log('You can now log in as admin / Admin@123');
}

run().catch(err => { console.error('Seed failed:', err); });
