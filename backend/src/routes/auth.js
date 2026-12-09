const express = require('express');
const rateLimit = require('express-rate-limit');
const { z } = require('zod');
const prisma = require('../lib/prisma');
const {
  signSessionToken,
  setSessionCookie,
  clearSessionCookie,
  hashPassword,
  verifyPassword,
  serializeUser,
  requireAuth,
  requireAdmin,
} = require('../lib/auth');

const router = express.Router();

// Dual IP + email rate limit: 10 attempts per 15 minutes
const loginIpLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many login attempts from this IP. Try again in 15 minutes.' },
});

const loginEmailLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => String(req.body?.email || '').toLowerCase().trim() || req.ip,
  message: { error: 'Too many login attempts for this account. Try again in 15 minutes.' },
});

router.get('/status', async (req, res, next) => {
  try {
    const [userCount, shop] = await Promise.all([
      prisma.user.count(),
      prisma.shopSettings.findUnique({ where: { id: 1 } }),
    ]);
    const onboarded = Boolean(userCount > 0 && shop?.onboarded);
    res.json({
      onboarded,
      hasAdmin: userCount > 0,
      shopName: shop?.shopName || 'NodeDR POS',
      currency: shop?.currency || 'INR',
      currencySymbol: shop?.currencySymbol || '₹',
    });
  } catch (err) {
    next(err);
  }
});

const registerSchema = z.object({
  name: z.string().min(2, 'Name must be at least 2 characters'),
  email: z.string().email('Valid email required'),
  password: z.string().min(6, 'Password must be at least 6 characters'),
});

router.post('/register', async (req, res, next) => {
  try {
    const userCount = await prisma.user.count();
    if (userCount > 0) {
      return res.status(403).json({ error: 'Initial admin account already registered' });
    }
    const parsed = registerSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Validation failed', details: parsed.error.flatten() });
    }

    const passwordHash = await hashPassword(parsed.data.password);
    const user = await prisma.user.create({
      data: {
        name: parsed.data.name.trim(),
        email: parsed.data.email.toLowerCase().trim(),
        passwordHash,
        role: 'admin',
        permissions: JSON.stringify({
          orders: true,
          purchasing: true,
          reports: true,
          discounts: true,
          returns: true,
          settings: true,
        }),
        maxDiscountPercent: 100,
        active: true,
      },
    });

    await prisma.shopSettings.upsert({
      where: { id: 1 },
      create: { id: 1, onboarded: false },
      update: {},
    });

    const token = signSessionToken(user);
    setSessionCookie(res, token);
    res.status(201).json({ user: serializeUser(user) });
  } catch (err) {
    next(err);
  }
});

const loginSchema = z.object({
  email: z.string().email('Valid email required'),
  password: z.string().min(1, 'Password required'),
});

router.post('/login', loginIpLimiter, loginEmailLimiter, async (req, res, next) => {
  try {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Validation failed', details: parsed.error.flatten() });
    }

    const email = parsed.data.email.toLowerCase().trim();
    const user = await prisma.user.findUnique({ where: { email } });
    if (!user || !user.active) {
      return res.status(401).json({ error: 'Invalid email or password' });
    }

    const valid = await verifyPassword(parsed.data.password, user.passwordHash);
    if (!valid) {
      return res.status(401).json({ error: 'Invalid email or password' });
    }

    const token = signSessionToken(user);
    setSessionCookie(res, token);
    const shop = await prisma.shopSettings.findUnique({ where: { id: 1 } });
    res.json({
      user: serializeUser(user),
      shop: shop
        ? {
            shopName: shop.shopName,
            currency: shop.currency,
            currencySymbol: shop.currencySymbol,
            serialTracking: shop.serialTracking,
            syncRole: shop.syncRole,
            onboarded: shop.onboarded,
          }
        : null,
    });
  } catch (err) {
    next(err);
  }
});

router.post('/logout', (req, res) => {
  clearSessionCookie(res);
  res.json({ ok: true });
});

router.get('/me', requireAuth, async (req, res) => {
  const shop = await prisma.shopSettings.findUnique({ where: { id: 1 } });
  res.json({
    user: serializeUser(req.user),
    shop: shop
      ? {
          shopName: shop.shopName,
          currency: shop.currency,
          currencySymbol: shop.currencySymbol,
          serialTracking: shop.serialTracking,
          syncRole: shop.syncRole,
          onboarded: shop.onboarded,
        }
      : null,
  });
});

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1),
  newPassword: z.string().min(6),
});

router.post('/change-password', requireAuth, async (req, res, next) => {
  try {
    const parsed = changePasswordSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Validation failed', details: parsed.error.flatten() });
    }

    const valid = await verifyPassword(parsed.data.currentPassword, req.user.passwordHash);
    if (!valid) {
      return res.status(400).json({ error: 'Current password is incorrect' });
    }

    const passwordHash = await hashPassword(parsed.data.newPassword);
    const updated = await prisma.user.update({
      where: { id: req.user.id },
      data: { passwordHash, tokenVersion: { increment: 1 } },
    });

    const token = signSessionToken(updated);
    setSessionCookie(res, token);
    res.json({ ok: true, user: serializeUser(updated) });
  } catch (err) {
    next(err);
  }
});

router.get('/users', requireAuth, requireAdmin, async (req, res, next) => {
  try {
    const users = await prisma.user.findMany({ orderBy: { createdAt: 'asc' } });
    res.json({ users: users.map(serializeUser) });
  } catch (err) {
    next(err);
  }
});

const createUserSchema = z.object({
  name: z.string().min(2),
  email: z.string().email(),
  password: z.string().min(6),
  role: z.enum(['admin', 'cashier', 'franchisor']).default('cashier'),
  permissions: z.record(z.boolean()).optional(),
  maxDiscountPercent: z.number().min(0).max(100).default(15),
  active: z.boolean().default(true),
});

router.post('/users', requireAuth, requireAdmin, async (req, res, next) => {
  try {
    const parsed = createUserSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Validation failed', details: parsed.error.flatten() });
    }

    const email = parsed.data.email.toLowerCase().trim();
    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) {
      return res.status(409).json({ error: 'Email already exists' });
    }

    const passwordHash = await hashPassword(parsed.data.password);
    const user = await prisma.user.create({
      data: {
        name: parsed.data.name.trim(),
        email,
        passwordHash,
        role: parsed.data.role,
        permissions: JSON.stringify(parsed.data.permissions || {}),
        maxDiscountPercent: parsed.data.maxDiscountPercent,
        active: parsed.data.active,
      },
    });
    res.status(201).json({ user: serializeUser(user) });
  } catch (err) {
    next(err);
  }
});

const updateUserSchema = z.object({
  name: z.string().min(2).optional(),
  role: z.enum(['admin', 'cashier', 'franchisor']).optional(),
  permissions: z.record(z.boolean()).optional(),
  maxDiscountPercent: z.number().min(0).max(100).optional(),
  active: z.boolean().optional(),
  password: z.string().min(6).optional(),
});

router.put('/users/:id', requireAuth, requireAdmin, async (req, res, next) => {
  try {
    const parsed = updateUserSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Validation failed', details: parsed.error.flatten() });
    }

    const target = await prisma.user.findUnique({ where: { id: req.params.id } });
    if (!target) {
      return res.status(404).json({ error: 'User not found' });
    }

    const data = {};
    if (parsed.data.name !== undefined) data.name = parsed.data.name.trim();
    if (parsed.data.role !== undefined) data.role = parsed.data.role;
    if (parsed.data.permissions !== undefined) {
      data.permissions = JSON.stringify(parsed.data.permissions);
    }
    if (parsed.data.maxDiscountPercent !== undefined) {
      data.maxDiscountPercent = parsed.data.maxDiscountPercent;
    }
    if (parsed.data.active !== undefined) data.active = parsed.data.active;
    if (parsed.data.password) {
      data.passwordHash = await hashPassword(parsed.data.password);
      data.tokenVersion = { increment: 1 };
    }

    const updated = await prisma.user.update({
      where: { id: req.params.id },
      data,
    });
    res.json({ user: serializeUser(updated) });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
