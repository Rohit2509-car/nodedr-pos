const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const prisma = require('./prisma');
const { hashToken } = require('./secretBox');

const COOKIE_NAME = 'nodedr_session';

function getJwtSecret() {
  return process.env.JWT_SECRET || 'nodedr-pos-dev-jwt-secret-change-in-production';
}

function parsePermissions(raw) {
  if (!raw) return {};
  if (typeof raw === 'object') return raw;
  try {
    return JSON.parse(raw);
  } catch {
    return {};
  }
}

function signSessionToken(user) {
  return jwt.sign(
    {
      sub: user.id,
      role: user.role,
      tv: user.tokenVersion,
    },
    getJwtSecret(),
    { expiresIn: '7d' }
  );
}

function setSessionCookie(res, token) {
  res.cookie(COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production' && process.env.COOKIE_SECURE === '1',
    path: '/',
    maxAge: 7 * 24 * 60 * 60 * 1000,
  });
}

function clearSessionCookie(res) {
  res.clearCookie(COOKIE_NAME, { path: '/' });
}

async function hashPassword(password) {
  return bcrypt.hash(String(password), 10);
}

async function verifyPassword(password, hash) {
  return bcrypt.compare(String(password), String(hash));
}

function serializeUser(user) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    permissions: parsePermissions(user.permissions),
    maxDiscountPercent: user.maxDiscountPercent,
    active: user.active,
    createdAt: user.createdAt,
  };
}

async function resolveSessionUser(req) {
  const token = req.cookies?.[COOKIE_NAME];
  if (!token) return null;
  try {
    const payload = jwt.verify(token, getJwtSecret());
    const user = await prisma.user.findUnique({ where: { id: payload.sub } });
    if (!user || !user.active || user.tokenVersion !== payload.tv) {
      return null;
    }
    return user;
  } catch {
    return null;
  }
}

async function requireAuth(req, res, next) {
  try {
    const user = await resolveSessionUser(req);
    if (!user) {
      return res.status(401).json({ error: 'Authentication required' });
    }
    req.user = user;
    req.userPermissions = parsePermissions(user.permissions);
    return next();
  } catch (err) {
    return next(err);
  }
}

function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user) return res.status(401).json({ error: 'Authentication required' });
    if (!roles.includes(req.user.role)) {
      return res.status(403).json({ error: 'Insufficient role permissions' });
    }
    return next();
  };
}

function requireAdmin(req, res, next) {
  return requireRole('admin')(req, res, next);
}

function hasPerm(user, perm) {
  if (!user) return false;
  if (user.role === 'admin') return true;
  if (user.role === 'franchisor') return perm === 'branches';
  const perms = parsePermissions(user.permissions);
  return Boolean(perms[perm]);
}

function requirePerm(perm) {
  return (req, res, next) => {
    if (!req.user) return res.status(401).json({ error: 'Authentication required' });
    if (!hasPerm(req.user, perm)) {
      return res.status(403).json({ error: `Missing permission: ${perm}` });
    }
    return next();
  };
}

function requireStaff(req, res, next) {
  if (!req.user) return res.status(401).json({ error: 'Authentication required' });
  if (req.user.role === 'franchisor') {
    return res.status(403).json({ error: 'Staff access only' });
  }
  return next();
}

async function authenticateApiKey(req) {
  const authHeader = req.headers.authorization || '';
  const xApiKey = req.headers['x-api-key'];
  let rawKey = '';
  if (authHeader.startsWith('Bearer ')) {
    rawKey = authHeader.slice(7).trim();
  } else if (typeof xApiKey === 'string') {
    rawKey = xApiKey.trim();
  }
  if (!rawKey) return null;

  const keyHash = hashToken(rawKey);
  const apiKey = await prisma.apiKey.findUnique({ where: { keyHash } });
  if (!apiKey || !apiKey.active) return null;

  await prisma.apiKey.update({
    where: { id: apiKey.id },
    data: { lastUsedAt: new Date() },
  }).catch(() => {});

  let scopes = [];
  try {
    scopes = JSON.parse(apiKey.scopes || '[]');
  } catch {
    scopes = [];
  }

  return { ...apiKey, parsedScopes: scopes };
}

function requireApiKey(requiredScope) {
  return async (req, res, next) => {
    try {
      const apiKey = await authenticateApiKey(req);
      if (!apiKey) {
        return res.status(401).json({ error: 'Invalid or missing API key' });
      }
      if (requiredScope && !apiKey.parsedScopes.includes(requiredScope) && !apiKey.parsedScopes.includes('*')) {
        return res.status(403).json({ error: `API key missing scope: ${requiredScope}` });
      }
      req.apiKey = apiKey;
      return next();
    } catch (err) {
      return next(err);
    }
  };
}

module.exports = {
  COOKIE_NAME,
  parsePermissions,
  signSessionToken,
  setSessionCookie,
  clearSessionCookie,
  hashPassword,
  verifyPassword,
  serializeUser,
  resolveSessionUser,
  requireAuth,
  requireRole,
  requireAdmin,
  requirePerm,
  requireStaff,
  hasPerm,
  authenticateApiKey,
  requireApiKey,
};
