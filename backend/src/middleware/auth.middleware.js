const jwt = require('jsonwebtoken');

function verifyToken(req, res, next) {
  const token = req.cookies.token;

  if (!token) {
    return res.status(401).json({ success: false, error: 'Authentication required' });
  }

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    req.user = decoded;
    next();
  } catch {
    return res.status(401).json({ success: false, error: 'Invalid or expired token' });
  }
}

function optionalVerifyToken(req, res, next) {
  const token = req.cookies.token;

  if (token) {
    try {
      req.user = jwt.verify(token, process.env.JWT_SECRET);
    } catch {
      // Treat invalid or expired tokens as unauthenticated
    }
  }

  next();
}

function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return res.status(403).json({ success: false, error: 'Forbidden' });
    }
    next();
  };
}

// Guards workspace-scoped routers against a partial session (post-login,
// pre-choose-workspace, or a 0-membership account) — without this, routes
// reading req.user.activeWorkspaceId hit Prisma with an undefined id and
// leak a raw 500 instead of a clean, actionable error.
function requireActiveWorkspace(req, res, next) {
  if (!req.user?.activeWorkspaceId) {
    return res.status(409).json({ success: false, error: 'No active workspace selected' });
  }
  next();
}

module.exports = { verifyToken, optionalVerifyToken, requireRole, requireActiveWorkspace };
