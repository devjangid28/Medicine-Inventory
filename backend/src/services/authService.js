const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const db = require('../db');

const JWT_SECRET = process.env.JWT_SECRET || 'change-me-in-production-pharmacy-secret';
const TOKEN_EXPIRY = process.env.JWT_EXPIRY || '8h';
const MAX_ATTEMPTS = 5;
const LOCK_MINUTES = 15;

function signToken(user) {
  return jwt.sign(
    { id: user.id, username: user.username, role: user.role },
    JWT_SECRET,
    { expiresIn: TOKEN_EXPIRY }
  );
}

function hashPassword(plain) {
  return bcrypt.hashSync(plain, 10);
}

// Log a login attempt for security auditing
async function logLoginAttempt(username, ip, success) {
  await db.insert('login_attempts', {
    username, ip_address: ip || '', success, attempted_at: new Date().toISOString(),
  });
}

// Count recent failed attempts within lock window
async function recentFailed(username) {
  const attempts = await db.where('login_attempts', { username, success: false });
  const windowMs = LOCK_MINUTES * 60 * 1000;
  const now = Date.now();
  return attempts.filter(a => {
    const t = new Date(a.attempted_at).getTime();
    return now - t < windowMs;
  }).length;
}

async function getUserByUsername(username) {
  const rows = await db.where('users', { username });
  return rows[0] || null;
}

// Check if a user is currently locked out
function isLocked(user) {
  if (!user.locked_until) return false;
  return new Date(user.locked_until) > new Date();
}

async function login({ username, password, ip }) {
  await logLoginAttempt(username, ip, false); // provisional; corrected below if success

  const user = await getUserByUsername(username);
  if (!user) {
    // generic error to avoid user enumeration
    const err = new Error('Invalid username or password'); err.status = 401; throw err;
  }
  if (user.status === 'Inactive') {
    const e = new Error('Account disabled. Contact administrator.'); e.status = 403; throw e;
  }
  if (isLocked(user)) {
    const until = new Date(user.locked_until);
    const e = new Error(`Account locked until ${until.toLocaleString()} (too many failed attempts)`); e.status = 423; throw e;
  }
  const ok = bcrypt.compareSync(password, user.password_hash);
  if (!ok) {
    const failed = (await recentFailed(username)) + 1;
    if (failed >= MAX_ATTEMPTS) {
      const until = new Date(Date.now() + LOCK_MINUTES * 60 * 1000);
      await db.update('users', user.id, { locked_until: until.toISOString(), status: 'Locked' });
      const e = new Error(`Too many failed attempts. Account locked for ${LOCK_MINUTES} minutes.`); e.status = 423; throw e;
    }
    const err = new Error('Invalid username or password'); err.status = 401; throw err;
  }
  // success: reset lockout & update last_login
  await db.update('users', user.id, { failed_attempts: 0, locked_until: null, status: 'Active', last_login: new Date().toISOString() });
  // correct provisional failed attempt -> log success
  const fails = await db.where('login_attempts', { username, success: false });
  // We already logged a failed attempt above for this request; update it to success
  // find most recent provisional one
  if (fails.length) {
    const latest = fails[fails.length - 1];
    await db.update('login_attempts', latest.id, { success: true });
  } else {
    await logLoginAttempt(username, ip, true);
  }
  const token = signToken(user);
  return { token, user: { id: user.id, username: user.username, email: user.email, role: user.role } };
}

function verifyToken(token) {
  return jwt.verify(token, JWT_SECRET);
}

async function register({ username, password, email, role = 'Staff' }) {
  const existing = await getUserByUsername(username);
  if (existing) throw new Error('Username already exists');
  const user = await db.insert('users', {
    username,
    password_hash: hashPassword(password),
    email: email || null,
    role,
    status: 'Active',
    failed_attempts: 0,
    locked_until: null,
    last_login: null,
  });
  return { id: user.id, username: user.username, email: user.email, role: user.role };
}

module.exports = { signToken, hashPassword, login, register, verifyToken, MAX_ATTEMPTS, LOCK_MINUTES };

