// Stock movement service — the heart of 100% traceability.
// Every movement mutates batch quantities AND writes an immutable audit
// transaction record.

const db = require('../db');

function todayStr(d = new Date()) {
  return d.toISOString();
}

// Log an audit-trail transaction (immutable movement record)
async function logTransaction(entry) {
  return db.insert('transactions', {
    transaction_type: entry.transaction_type, // Purchase/Sale/Return/Adjustment/Transfer/Expiry/Import/Reserve/PO
    medicine_id: entry.medicine_id,
    batch_id: entry.batch_id,
    medicine_name: entry.medicine_name,
    batch_number: entry.batch_number,
    quantity_changed: entry.quantity_changed || 0,
    previous_quantity: entry.previous_quantity,
    new_quantity: entry.new_quantity,
    transaction_date: entry.transaction_date || todayStr(),
    user_id: entry.user_id || null,
    user_name: entry.user_name || 'System',
    reason: entry.reason || '',
    reference_document: entry.reference_document || '',
    ip_address: entry.ip_address || '',
  });
}

// Get a batch with live computed fields
async function getBatch(batchId) {
  const batch = await db.find('batches', parseInt(batchId));
  if (!batch) return null;
  const sold = await db.sum('transactions', 'quantity_changed', { batch_id: batch.id, transaction_type: 'Sale' });
  const returned = await db.sum('transactions', 'quantity_changed', { batch_id: batch.id, transaction_type: 'Return' });
  const av = Number(batch.quantity_available) || 0;
  return { ...batch, _sold: sold, _returned: returned };
}

// Compute an "effective available" quantity for a batch given today.
// Available = quantity_available (already maintained) ; but if expired, treat as 0 for sale.
function isExpired(batch) {
  if (!batch.expiry_date) return false;
  const exp = new Date(batch.expiry_date);
  const now = new Date();
  return exp < now;
}

function daysToExpiry(batch) {
  if (!batch.expiry_date) return null;
  const exp = new Date(batch.expiry_date);
  const now = new Date();
  now.setHours(0, 0, 0, 0);
  exp.setHours(0, 0, 0, 0);
  return Math.floor((exp - now) / 86400000);
}

// Refresh a batch's status from its expiry and quantity automatically.
async function refreshBatchStatus(batch) {
  let status = batch.status;
  if (isExpired(batch)) status = 'Expired';
  else if ((batch.quantity_available || 0) <= 0 && batch.quantity_received > 0) status = 'Depleted';
  else status = 'Active';
  if (status !== batch.status) {
    await db.update('batches', batch.id, { status });
  }
  return status;
}

// Main stock mutation. direction '+1' adds, '-1' removes.
// Bumps quantity_available on the batch and logs the transaction.
async function mutateStock({ batchId, quantity, direction, type, user, reason, reference, ip }) {
  const batch = await getBatch(batchId);
  if (!batch) throw new Error('Batch not found');
  const qty = Math.abs(Number(quantity));
  if (!qty) throw new Error('Quantity must be non-zero');
  if (direction === -1 && qty > (batch.quantity_available || 0)) {
    throw new Error(`Insufficient stock. Available: ${batch.quantity_available}`);
  }
  // Do not allow selling expired batches
  if (direction === -1 && isExpired(batch)) {
    throw new Error('Cannot dispense from an expired batch');
  }
  const prev = Number(batch.quantity_available) || 0;
  const next = direction === 1 ? prev + qty : prev - qty;
  const med = batch.medicine_id ? await db.find('medicines', batch.medicine_id) : null;

  await db.update('batches', batch.id, { quantity_available: next });
  await logTransaction({
    transaction_type: type,
    medicine_id: batch.medicine_id,
    batch_id: batch.id,
    medicine_name: med ? med.medicine_name : batch.medicine_name,
    batch_number: batch.batch_number,
    quantity_changed: direction === 1 ? qty : -qty,
    previous_quantity: prev,
    new_quantity: next,
    user_id: user && user.id,
    user_name: user ? user.username : 'System',
    reason: reason || '',
    reference_document: reference || '',
    ip_address: ip || '',
  });
  await refreshBatchStatus(await db.find('batches', batch.id));
  return { prev, next, batch: { ...batch, quantity_available: next } };
}

// Purchase / GRN: add stock to a batch (creates batch if not provided)
async function receiveStock(batchData, user, ip) {
  if (batchData.id) {
    await mutateStock({
      batchId: batchData.id, quantity: batchData.quantity_received, direction: 1,
      type: 'Purchase', user, reason: batchData.reason || 'Goods receipt',
      reference: batchData.purchase_invoice_no, ip,
    });
    return db.find('batches', batchData.id);
  }
  const batch = await db.insert('batches', {
    medicine_id: batchData.medicine_id,
    batch_number: batchData.batch_number,
    manufacturing_date: batchData.manufacturing_date || null,
    expiry_date: batchData.expiry_date,
    purchase_price: batchData.purchase_price || 0,
    selling_price: batchData.selling_price || 0,
    quantity_received: batchData.quantity_received || 0,
    quantity_available: batchData.quantity_received || 0,
    quantity_reserved: 0,
    supplier_name: batchData.supplier_name || '',
    supplier_contact: batchData.supplier_contact || '',
    purchase_invoice_no: batchData.purchase_invoice_no || '',
    purchase_date: batchData.purchase_date || todayStr(),
    shelf_location: batchData.shelf_location || '',
    status: 'Active',
  });
  const med = batchData.medicine_id ? await db.find('medicines', batchData.medicine_id) : null;
  await logTransaction({
    transaction_type: 'Purchase',
    medicine_id: batch.medicine_id,
    batch_id: batch.id,
    medicine_name: med ? med.medicine_name : '',
    batch_number: batch.batch_number,
    quantity_changed: batch.quantity_received,
    previous_quantity: 0,
    new_quantity: batch.quantity_available,
    user_id: user && user.id,
    user_name: user ? user.username : 'System',
    reason: 'Goods receipt',
    reference_document: batch.purchase_invoice_no,
    ip_address: ip || '',
  });
  await refreshBatchStatus(batch);
  return batch;
}

// Transfer stock between shelf locations (same batch or new batch)
async function transferStock({ batchId, quantity, fromLocation, toLocation, user, reason, ip }) {
  const batch = await getBatch(batchId);
  if (!batch) throw new Error('Batch not found');
  await mutateStock({
    batchId, quantity, direction: -1, type: 'Transfer',
    user, reason: reason || `Transferred from ${fromLocation} to ${toLocation}: ${fromLocation} -> ${toLocation}`,
    reference: `TRF-${fromLocation||''}-${toLocation||''}`, ip,
  });
  await db.update('batches', batch.id, { shelf_location: toLocation || batch.shelf_location });
  return { ok: true };
}

module.exports = {
  logTransaction, getBatch, isExpired, daysToExpiry, refreshBatchStatus,
  mutateStock, receiveStock, transferStock,
};
