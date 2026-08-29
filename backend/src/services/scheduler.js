// Daily expiry monitoring & low-stock notification generator.
// Runs on startup and then periodically (default every 12h, configurable).

const db = require('../db');
const stockService = require('./stockService');

async function createNotification(type, message) {
  await db.insert('notifications', { type, message, is_read: false, created_at: new Date().toISOString() });
}

async function runExpiryMonitor() {
  const batches = await db.list('batches');
  const medicines = await db.list('medicines');
  const medMap = {}; for (const m of medicines) medMap[m.id] = m;

  for (const b of batches) {
    const prevStatus = b.status;
    const isExp = stockService.isExpired(b);
    const medName = medMap[b.medicine_id] ? medMap[b.medicine_id].medicine_name : '';

    if (isExp && prevStatus !== 'Expired') {
      // Transition to Expired — block from sale and log audit + notify
      await db.update('batches', b.id, { status: 'Expired' });
      await stockService.logTransaction({
        transaction_type: 'Expiry', medicine_id: b.medicine_id, batch_id: b.id,
        medicine_name: medName, batch_number: b.batch_number, quantity_changed: 0,
        previous_quantity: b.quantity_available, new_quantity: b.quantity_available,
        reason: 'Batch expired - blocked from dispensing', reference_document: '',
      });
      await createNotification('expiry', `Batch ${b.batch_number} of ${medName} has expired and is blocked.`);
    } else if (!isExp && prevStatus === 'Expired') {
      await db.update('batches', b.id, { status: 'Active' });
    }
  }

  // Low stock notifications
  for (const m of medicines) {
    const bs = batches.filter(x => x.medicine_id === m.id);
    const avail = bs.reduce((s, x) => s + (x.quantity_available || 0), 0);
    if ((m.reorder_level || 0) > 0 && avail <= m.reorder_level) {
      await createNotification('low-stock', `${m.medicine_name} is low on stock (${avail} left, reorder at ${m.reorder_level}).`);
    }
  }
}

let timer = null;
function startScheduler() {
  if (timer) return;
  const hours = parseInt(process.env.SCHEDULER_HOURS || '12', 10);
  runExpiryMonitor().catch(err => console.error('[scheduler] expiry monitor error:', err.message));
  timer = setInterval(() => {
    runExpiryMonitor().catch(err => console.error('[scheduler] expiry monitor error:', err.message));
  }, hours * 3600 * 1000);
  console.log(`[scheduler] Expiry/low-stock monitor running every ${hours}h`);
}

module.exports = { startScheduler, runExpiryMonitor, createNotification };
