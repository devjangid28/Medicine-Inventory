// Sales / dispensing service. Enforces FEFO batch selection and writes audit
// trail per sale item.

const db = require('../db');
const stockService = require('./stockService');

let invoiceCounter = 1000;

async function nextInvoiceNumber() {
  invoiceCounter++;
  return `INV-${new Date().getFullYear()}-${String(invoiceCounter).padStart(5, '0')}`;
}

/**
 * Create a sale.
 * items: [{ medicine_id, quantity, price_per_unit, gst_rate, batch_id? }]
 * If batch_id is omitted, FEFO (First-Expiry-First-Out) selects the batch
 * with the earliest expiry date that has sufficient stock.
 */
async function createSale({ items, patient_name, prescription_id, payment_mode, discount, user, ip }) {
  if (!Array.isArray(items) || !items.length) throw new Error('No sale items provided');

  const saleItems = [];
  let totalAmount = 0, gstAmount = 0;

  for (const it of items) {
    const med = await db.find('medicines', parseInt(it.medicine_id, 10));
    if (!med) throw new Error(`Medicine #${it.medicine_id} not found`);
    const qty = parseInt(it.quantity, 10);
    if (!qty || qty < 1) throw new Error(`Invalid quantity for ${med.medicine_name}`);
    const gstRate = it.gst_rate !== undefined ? Number(it.gst_rate) : Number(med.gst_rate || 0);

    // Determine batch via FEFO unless specified
    let batch = null;
    if (it.batch_id) {
      batch = await db.find('batches', parseInt(it.batch_id, 10));
      if (!batch) throw new Error(`Batch #${it.batch_id} not found`);
    } else {
      const feasible = (await db.where('batches', { medicine_id: med.id }))
        .filter(b => b.status === 'Active' && (b.quantity_available || 0) >= qty && !stockService.isExpired(b))
        .sort((a, b) => new Date(a.expiry_date) - new Date(b.expiry_date));
      if (!feasible.length) throw new Error(`Insufficient active stock for ${med.medicine_name} (need ${qty})`);
      batch = feasible[0];
    }

    // Rate = caller's price, or the price of the batch it will be dispensed from
    const rate = it.price_per_unit !== undefined ? Number(it.price_per_unit) : Number(batch.selling_price || 0);

    // deduct from batch (validates available + expiry)
    const { prev, next } = await stockService.mutateStock({
      batchId: batch.id, quantity: qty, direction: -1, type: 'Sale',
      user, reason: 'Dispensed', reference: '', ip,
    });
    void prev; void next;

    const gstAmt = Number(((rate * gstRate) / 100).toFixed(2));
    const totalAmt = Number(((rate + gstAmt) * qty).toFixed(2));
    totalAmount += totalAmt;
    gstAmount += gstAmt * qty;

    saleItems.push({
      medicine_id: med.id, batch_id: batch.id, medicine_name: med.medicine_name,
      batch_number: batch.batch_number, quantity: qty,
      price_per_unit: rate, gst_rate: gstRate, gst_amount: gstAmt * qty, total_amount: totalAmt,
    });
  }

  const discountVal = Number(discount || 0);
  const netAmount = (totalAmount - discountVal).toFixed(2);

  const invoice_number = await nextInvoiceNumber();
  const sale = await db.insert('sales', {
    invoice_number, invoice_date: new Date().toISOString(),
    patient_name: patient_name || null, prescription_id: prescription_id || null,
    total_amount: totalAmount.toFixed(2), gst_amount: gstAmount.toFixed(2),
    discount: discountVal, net_amount: netAmount,
    payment_mode: payment_mode || 'Cash', user_id: user && user.id, status: 'Completed',
  });

  for (const si of saleItems) await db.insert('sale_items', { sale_id: sale.id, ...si });

  // update references on transactions to invoice number
  for (const si of saleItems) {
    const tx = await db.where('transactions', { batch_id: si.batch_id, reference_document: '' });
    // set reference for the most recent sale transaction of that batch
    if (tx.length) {
      await db.update('transactions', tx[tx.length - 1].id, { reference_document: invoice_number, sale_id: sale.id });
    }
  }

  return db.find('sales', sale.id);
}

async function getSaleWithItems(saleId) {
  const sale = await db.find('sales', parseInt(saleId, 10));
  if (!sale) return null;
  const items = await db.where('sale_items', { sale_id: sale.id });
  return { ...sale, items };
}

/**
 * Process a return of sale items.
 * items: [{ sale_item_id, quantity }]
 */
async function processReturn({ sale_id, items, reason, user, ip }) {
  const sale = await db.find('sales', parseInt(sale_id, 10));
  if (!sale) throw new Error('Sale not found');
  if (!Array.isArray(items) || !items.length) throw new Error('No return items');

  const returnItems = [];
  let totalAmount = 0;

  for (const it of items) {
    const saleItem = await db.find('sale_items', parseInt(it.sale_item_id, 10));
    if (!saleItem) throw new Error('Sale item not found');
    const qty = parseInt(it.quantity, 10);
    if (!qty) throw new Error('Return quantity must be > 0');

    // add stock back to the batch
    await stockService.mutateStock({
      batchId: saleItem.batch_id, quantity: qty, direction: 1, type: 'Return',
      user, reason: reason || 'Customer return', reference: sale.invoice_number, ip,
    });

    const lineTotal = Number((saleItem.price_per_unit * qty).toFixed(2));
    totalAmount += lineTotal;
    returnItems.push({
      sale_item_id: saleItem.id, medicine_id: saleItem.medicine_id, batch_id: saleItem.batch_id,
      medicine_name: saleItem.medicine_name, batch_number: saleItem.batch_number,
      quantity: qty, price_per_unit: saleItem.price_per_unit, total_amount: lineTotal,
    });
  }

  const return_number = `RET-${sale.invoice_number.split('-').slice(-1)[0]}`;
  const ret = await db.insert('returns', {
    return_number, sale_id: sale.id, return_date: new Date().toISOString(),
    reason: reason || 'Customer return', total_amount: totalAmount.toFixed(2),
    user_id: user && user.id,
  });
  for (const ri of returnItems) await db.insert('return_items', { return_id: ret.id, ...ri });
  return db.find('returns', ret.id);
}

module.exports = { createSale, getSaleWithItems, processReturn, nextInvoiceNumber };
