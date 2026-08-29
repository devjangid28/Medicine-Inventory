// Wrap async route handlers to forward errors to the error middleware
const asyncHandler = fn => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

// Standard pagination extractor -> { limit, offset, page }
function paginate(query, defaultLimit = 20) {
  const page = Math.max(parseInt(query.page || '1', 10), 1);
  const limit = Math.min(Math.max(parseInt(query.limit || String(defaultLimit), 10), 1), 200);
  const offset = (page - 1) * limit;
  return { page, limit, offset };
}

module.exports = { asyncHandler, paginate };
