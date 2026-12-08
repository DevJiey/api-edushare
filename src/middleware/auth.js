const jwt = require('jsonwebtoken');
const prisma = require('../config/prisma');

async function authenticate(req, res, next) {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ error: 'Authentication required. Please log in.' });
    }

    const token = authHeader.split(' ')[1];
    const decoded = jwt.verify(token, process.env.JWT_SECRET);

    const user = await prisma.user.findUnique({
      where: { id: decoded.userId },
      select: {
        id: true,
        student_no: true,
        full_name: true,
        email: true,
        role: true,
        year_level: true,
        proof_image_url: true,
        status: true,
        created_at: true,
      },
    });

    if (!user) {
      return res.status(401).json({ error: 'Invalid token: user no longer exists.' });
    }

    req.user = user;
    next();
  } catch (err) {
    if (err.name === 'TokenExpiredError') {
      return res.status(401).json({ error: 'Session expired. Please log in again.' });
    }
    return res.status(401).json({ error: 'Invalid authentication token.' });
  }
}

function requireActive(req, res, next) {
  if (!req.user) {
    return res.status(401).json({ error: 'Authentication required.' });
  }
  if (req.user.status === 'pending') {
    return res.status(403).json({
      error: 'Account pending verification. An Admin must approve your BCP enrollment proof before you can perform this action.',
      code: 'ACCOUNT_PENDING',
    });
  }
  if (req.user.status === 'rejected') {
    return res.status(403).json({
      error: 'Account verification was rejected. Please contact the BSIT department administrator.',
      code: 'ACCOUNT_REJECTED',
    });
  }
  next();
}

function requireRole(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ error: 'Authentication required.' });
    }
    if (!allowedRoles.includes(req.user.role)) {
      return res.status(403).json({
        error: `Access denied. Required role: ${allowedRoles.join(' or ')}.`,
        code: 'INSUFFICIENT_ROLE',
      });
    }
    next();
  };
}

async function optionalAuthenticate(req, _res, next) {
  try {
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      const token = authHeader.split(' ')[1];
      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      const user = await prisma.user.findUnique({
        where: { id: decoded.userId },
        select: { id: true, role: true, status: true },
      });
      if (user) req.user = user;
    }
  } catch {
    // Ignore invalid/expired token on optional-auth routes
  }
  next();
}

module.exports = {
  authenticate,
  optionalAuthenticate,
  requireActive,
  requireRole,
};
