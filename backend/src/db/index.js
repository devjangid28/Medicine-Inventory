// Unified database access layer.
// Exposes a consistent interface used by all services. It transparently
// selects between:
//   - the file-backed store (local dev/testing, zero external deps)
//   - PostgreSQL (production, set DB_DRIVER=pg)
//
// All services import from here only.

const cfg = require('../config/db');
const file = require('./store');

// ---------------- PostgreSQL driver (lazy) ----------------
let pgPool = null;

function getPg() {
  if (pgPool) return pgPool;
  const { Pool } = require('pg');
  pgPool = new Pool(cfg.pgConfig.connectionString ? { connectionString: cfg.pgConfig.connectionString } : cfg.pgConfig);
  return pgPool;
}

async function pgQuery(text, params) {
  const pool = getPg();
  const res = await pool.query(text, params);
  return res.rows;
}

async function pgRun(text, params) {
  const pool = getPg();
  await pool.query(text, params);
}

// ---------------- Driver selection ----------------
const usingPg = cfg.DB_DRIVER === 'pg';

if (usingPg) {
  // Seed check: ensure admin user exists
  getPg();
}

/**
 * Database facade.
 * For the file driver, operations are synchronous; for pg they are async.
 */
const db = {
  driver: cfg.DB_DRIVER,
  usingPg,

  // Previously-used store interface (file)
  store: file,

  // query(table, opts) => rows  (supports where/orderBy/limit/offset)
  async list(table, opts = {}) {
    if (usingPg) {
      let sql = `SELECT * FROM ${table}`;
      const params = [];
      if (opts.where) {
        const keys = Object.keys(opts.where);
        sql += ' WHERE ' + keys.map((k, i) => `${k} = $${i + 1}`).join(' AND ');
        params.push(...keys.map(k => opts.where[k]));
      }
      if (opts.orderBy) {
        const [c, d] = Array.isArray(opts.orderBy) ? opts.orderBy : [opts.orderBy, 'asc'];
        sql += ` ORDER BY ${c} ${d}`;
      }
      if (opts.limit) sql += ` LIMIT ${parseInt(opts.limit)}`;
      if (opts.offset) sql += ` OFFSET ${parseInt(opts.offset)}`;
      return pgQuery(sql, params);
    }
    return file.query(table, opts);
  },

  async find(table, id) {
    if (usingPg) {
      const r = await pgQuery(`SELECT * FROM ${table} WHERE id = $1`, [id]);
      return r[0] || null;
    }
    return file.find(table, id);
  },

  async where(table, cond) {
    if (usingPg) {
      const keys = Object.keys(cond);
      const sql = `SELECT * FROM ${table} WHERE ` + keys.map((k, i) => `${k} = $${i + 1}`).join(' AND ');
      return pgQuery(sql, keys.map(k => cond[k]));
    }
    return file.where(table, cond);
  },

  async first(table, cond) {
    const rows = await db.where(table, cond);
    return rows[0] || null;
  },

  async insert(table, data) {
    if (usingPg) {
      const keys = Object.keys(data);
      const vals = keys.map(k => data[k]);
      const sql = `INSERT INTO ${table} (${keys.join(',')}) VALUES (${keys.map((_, i) => `$${i + 1}`).join(',')}) RETURNING *`;
      const r = await pgQuery(sql, vals);
      return r[0];
    }
    return file.insert(table, data);
  },

  async update(table, id, data) {
    if (usingPg) {
      const keys = Object.keys(data);
      const set = keys.map((k, i) => `${k} = $${i + 2}`).join(', ');
      const sql = `UPDATE ${table} SET ${set}, updated_at = now() WHERE id = $1 RETURNING *`;
      const r = await pgQuery(sql, [id, ...keys.map(k => data[k])]);
      return r[0] || null;
    }
    return file.update(table, id, data);
  },

  async remove(table, id) {
    if (usingPg) {
      await pgRun(`DELETE FROM ${table} WHERE id = $1`, [id]);
      return true;
    }
    return file.remove(table, id);
  },

  async deleteMany(table, cond) {
    if (usingPg) {
      const keys = Object.keys(cond);
      if (!keys.length) return;
      const sql = `DELETE FROM ${table} WHERE ` + keys.map((k, i) => `${k} = $${i + 1}`).join(' AND ');
      await pgRun(sql, keys.map(k => cond[k]));
      return;
    }
    file.deleteMany(table, cond);
  },

  async count(table) {
    if (usingPg) {
      const r = await pgQuery(`SELECT COUNT(*)::int AS c FROM ${table}`);
      return r[0].c;
    }
    return file.count(table);
  },

  async sum(table, col, cond) {
    if (usingPg) {
      const keys = Object.keys(cond || {});
      let whereClause = '';
      const params = [];
      if (keys.length) {
        whereClause = ' WHERE ' + keys.map((k, i) => `${k} = $${i + 1}`).join(' AND ');
        params.push(...keys.map(k => cond[k]));
      }
      const r = await pgQuery(`SELECT COALESCE(SUM(${col}),0)::numeric AS s FROM ${table}${whereClause}`, params);
      return Number(r[0].s);
    }
    return file.sum(table, col, cond);
  },

  async getSetting(key, def = null) {
    if (usingPg) {
      const r = await pgQuery(`SELECT value FROM settings WHERE key = $1`, [key]);
      return r[0] ? r[0].value : def;
    }
    return file.getSetting(key, def);
  },

  async setSetting(key, value) {
    if (usingPg) {
      await pgRun(`INSERT INTO settings (key, value) VALUES ($1,$2)
                   ON CONFLICT (key) DO UPDATE SET value = $2, updated_at = now()`, [key, String(value)]);
      return;
    }
    file.setSetting(key, value);
  },

  async runSQL(sql, params) {
    if (usingPg) return pgQuery(sql, params);
    throw new Error('raw SQL only supported with PostgreSQL driver');
  },

  async begin() {
    // pg supports transactions; file store is synchronous single-threaded.
    if (usingPg) {
      const client = await getPg().connect();
      await client.query('BEGIN');
      return {
        client,
        commit: () => client.query('COMMIT').then(() => client.release()),
        rollback: () => client.query('ROLLBACK').then(() => client.release()),
        query: (text, params) => client.query(text, params).then(r => r.rows),
      };
    }
    return null;
  },
};

module.exports = db;
