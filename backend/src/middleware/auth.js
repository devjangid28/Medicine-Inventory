const authService = require('../services/authService');

// Attach authenticated user to req.user
function authenticate(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) return res.status(401).json({ error: 'Authentication required' });
  try {
    const payload = authService.verifyToken(token);
    req.user = payload;
    // capture client IP for audit trail
    req.clientIp = req.headers['x-forwarded-for'] || req.socket.remoteAddress || '';
    next();
  } catch (e) {
    return res.status(401).json({ error: 'Invalid or expired token' });
  }
}

// Role-based access control: only allow listed roles
function authorize(...roles) {
  return (req, res, next) => {
    if (!req.user) return res.status(401).json({ error: 'Authentication required' });
    if (!roles.includes(req.user.role)) {
      return res.status(403).json({ error: `Access denied. Required role(s): ${roles.join(', ')}` });
    }
    next();
  };
}

function errorHandler(err, req, res, next) {
  void next;
  const status = err.status || 500;
  console.error('[ERROR]', err.message, err.stack);
  res.status(status).json({ error: err.message || 'Internal server error' });
}

function notFound(req, res) {
  res.status(404).json({ error: 'Route not found' });
}

module.exports = { authenticate, authorize, errorHandler, notFound };
