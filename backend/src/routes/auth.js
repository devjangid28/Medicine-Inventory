const express = require('express');
const router = express.Router();
const authService = require('../services/authService');
const { authenticate, authorize } = require('../middleware/auth');
const { asyncHandler } = require('../utils/helpers');

router.post('/login', asyncHandler(async (req, res) => {
  const { username, password } = req.body;
  if (!username || !password) return res.status(400).json({ error: 'Username and password required' });
  const result = await authService.login({ username, password, ip: req.clientIp });
  res.json(result);
}));

router.post('/logout', authenticate, asyncHandler(async (req, res) => {
  // Stateless JWT — client discards token. Log for audit.
  res.json({ ok: true });
}));

router.post('/register', authenticate, authorize('Admin'), asyncHandler(async (req, res) => {
  const { username, password, email, role } = req.body;
  if (!username || !password) return res.status(400).json({ error: 'Username and password required' });
  const user = await authService.register({ username, password, email, role });
  res.status(201).json(user);
}));

router.get('/me', authenticate, asyncHandler(async (req, res) => {
  const db = require('../db');
  const user = await db.find('users', req.user.id);
  if (!user) return res.status(401).json({ error: 'User not found' });
  res.json({ id: user.id, username: user.username, email: user.email, role: user.role, last_login: user.last_login });
}));

module.exports = router;
