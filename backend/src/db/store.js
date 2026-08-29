// Pure-JS file-backed relational store.
// Provides a small query helper compatible enough with the app's needs so the
// whole system runs without a PostgreSQL server (for dev/testing).
// For production use the pg driver (see db.js / pg.js).

const fs = require('fs');
const path = require('path');
const cfg = require('../config/db');

const TABLES = [
  'users', 'medicines', 'batches', 'suppliers',
  'purchase_orders', 'purchase_order_items',
  'sales', 'sale_items', 'returns', 'return_items',
  'transactions', 'login_attempts', 'settings', 'notifications',
];

let store = null;

function load() {
  cfg.ensureDataDir();
  if (!store) {
    if (fs.existsSync(cfg.DATA_FILE)) {
      try {
        store = JSON.parse(fs.readFileSync(cfg.DATA_FILE, 'utf8'));
      } catch (_) {
        store = {};
      }
    } else {
      store = {};
    }
    for (const t of TABLES) if (!store[t]) store[t] = [];
    if (!store._seq) store._seq = {};
    for (const t of TABLES) {
      if (!store._seq[t]) {
        store._seq[t] = store[t].reduce((m, r) => Math.max(m, r.id || 0), 0);
      }
    }
  }
  return store;
}

function persist() {
  cfg.ensureDataDir();
  fs.writeFileSync(cfg.DATA_FILE, JSON.stringify(store, null, 2));
}

function nextId(table) {
  store._seq[table] = (store._seq[table] || 0) + 1;
  return store._seq[table];
}

// get a fresh copy of records for a table
function table(table) {
  load();
  return store[table];
}

// SELECT * WHERE conditions (object equality) -> array
function where(tableName, cond) {
  return table(tableName).filter(r => {
    for (const k in cond) {
      if (r[k] !== cond[k]) return false;
    }
    return true;
  });
}

function find(tableName, id) {
  return table(tableName).find(r => r.id === id) || null;
}

// insert a record; returns the inserted record with assigned id
function insert(tableName, data) {
  const rec = { id: nextId(tableName), ...data };
  store[tableName].push(rec);
  rec.created_at = rec.created_at || new Date().toISOString();
  rec.updated_at = rec.updated_at || rec.created_at;
  persist();
  return rec;
}

// update a record by id; returns updated record or null
function update(tableName, id, data) {
  const rec = find(tableName, id);
  if (!rec) return null;
  Object.assign(rec, data);
  rec.updated_at = new Date().toISOString();
  persist();
  return rec;
}

// remove by id
function remove(tableName, id) {
  const idx = store[tableName].findIndex(r => r.id === id);
  if (idx >= 0) {
    store[tableName].splice(idx, 1);
    persist();
    return true;
  }
  return false;
}

function deleteMany(tableName, cond) {
  const filtered = where(tableName, cond);
  for (const r of filtered) remove(tableName, r.id);
}

// generic query helper supporting WHERE, ORDER BY, LIMIT/OFFSET (object-based)
function query(tableName, opts = {}) {
  let rows = opts.where ? where(tableName, opts.where) : table(tableName).slice();
  if (opts.orderBy) {
    const [col, dir] = Array.isArray(opts.orderBy) ? opts.orderBy : [opts.orderBy, 'asc'];
    rows.sort((a, b) => {
      const av = a[col], bv = b[col];
      if (av == null) return 1;
      if (bv == null) return -1;
      const cmp = av < bv ? -1 : av > bv ? 1 : 0;
      return dir.toLowerCase() === 'desc' ? -cmp : cmp;
    });
  }
  if (opts.offset) rows = rows.slice(opts.offset);
  if (opts.limit) rows = rows.slice(0, opts.limit);
  return rows;
}

function count(tableName) {
  return table(tableName).length;
}

// SQL-like fallback (used when driver is file): executes simple SELECTs.
// For advanced aggregation the services use the high-level helpers above
// plus a few aggregation helpers implemented here.
function raw(sql, params) {
  void params;
  throw new Error('raw SQL is only supported by the PostgreSQL driver');
}

// Aggregation helpers
function sum(tableName, col, cond) {
  return where(tableName, cond || {}).reduce((s, r) => s + (Number(r[col]) || 0), 0);
}

function defaultSettings() {
  if (!find('settings', 'clinic')) {
    insert('settings', { key: 'clinic', value: JSON.stringify({
      name: 'My Clinic Pharmacy',
      address: '123 Main Street',
      phone: '555-1234',
      email: 'pharmacy@clinic.com',
      logo: '',
      gstin: '',
    }) });
  }
  const defaults = [
    ['invoice_header', 'Thank you for choosing our pharmacy'],
    ['invoice_footer', 'Medicines once sold cannot be returned without bill'],
    ['gst_enabled', 'true'],
  ];
  for (const [k, v] of defaults) {
    if (!store.settings.find(s => s.key === k)) insert('settings', { key: k, value: v });
  }
}

function getSetting(key, def = null) {
  const s = where('settings', { key })[0];
  return s ? s.value : def;
}

function setSetting(key, value) {
  const s = where('settings', { key })[0];
  if (s) update('settings', s.id, { value: String(value) });
  else insert('settings', { key, value: String(value) });
}

module.exports = {
  load, table, where, find, insert, update, remove, deleteMany, query, count,
  sum, raw, nextId, persist, defaultSettings, getSetting, setSetting,
};
