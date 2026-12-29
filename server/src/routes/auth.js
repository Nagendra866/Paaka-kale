const crypto = require('node:crypto');
const express = require('express');
const { metric } = require('@vercel/functions');
const { queryOne, execute, insertAndGetId, hashPassword, verifyPassword } = require('../db');
const { requireAuth, requireAdmin } = require('../middleware/auth');
const asyncHandler = require('../utils/asyncHandler');

const router = express.Router();

async function createSession(userId) {
  const token = crypto.randomBytes(32).toString('hex');
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
  await execute(
    `
    INSERT INTO sessions (token, user_id, expires_at)
    VALUES (?, ?, ?)
  `,
    [token, userId, expiresAt]
  );
  return { token, expiresAt };
}

router.post(
  '/register',
  asyncHandler(async (req, res) => {
    const name = String(req.body.name || '').trim();
    const email = String(req.body.email || '').trim().toLowerCase();
    const phone = String(req.body.phone || '').trim();
    const password = String(req.body.password || '');

    if (name.length < 2) {
      return res.status(400).json({ error: 'Please enter your full name.' });
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({ error: 'Please enter a valid email address.' });
    }
    if (password.length < 6) {
      return res.status(400).json({ error: 'Password must be at least 6 characters.' });
    }

    const existing = await queryOne('SELECT id FROM users WHERE LOWER(email) = LOWER(?)', [email]);
    if (existing) {
      metric('auth.register', 1, { outcome: 'conflict' });
      return res.status(409).json({ error: 'An account with this email already exists.' });
    }

    const userId = await insertAndGetId(
      `
      INSERT INTO users (name, email, phone, password_hash, role)
      VALUES (?, ?, ?, ?, 'customer')
    `,
      [name, email, phone, hashPassword(password)]
    );

    const { token } = await createSession(userId);
    const user = await queryOne(
      'SELECT id, name, email, phone, role, created_at FROM users WHERE id = ?',
      [userId]
    );

    metric('auth.register', 1, { outcome: 'success' });
    res.status(201).json({ token, user });
  })
);

// Customer login portal (separate from Admin portal)
router.post(
  '/login',
  asyncHandler(async (req, res) => {
    const email = String(req.body.email || '').trim().toLowerCase();
    const password = String(req.body.password || '');

    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password are required.' });
    }

    const row = await queryOne('SELECT * FROM users WHERE LOWER(email) = LOWER(?)', [email]);
    if (!row || !verifyPassword(password, row.password_hash)) {
      metric('auth.login', 1, { outcome: 'invalid_credentials', role: 'customer' });
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    // Strictly separate Admin credentials from customer login portal
    if (row.role === 'admin') {
      metric('auth.login', 1, { outcome: 'wrong_portal', role: 'admin' });
      return res.status(403).json({
        error: 'Administrator accounts must sign in through the separate Admin Portal (/admin/login).',
      });
    }

    const { token } = await createSession(row.id);
    const user = {
      id: row.id,
      name: row.name,
      email: row.email,
      phone: row.phone,
      role: row.role,
      created_at: row.created_at,
    };

    metric('auth.login', 1, { outcome: 'success', role: 'customer' });
    res.json({ token, user });
  })
);

// Dedicated Admin-only login endpoint
router.post(
  '/admin/login',
  asyncHandler(async (req, res) => {
    const email = String(req.body.email || '').trim().toLowerCase();
    const password = String(req.body.password || '');

    if (!email || !password) {
      return res.status(400).json({ error: 'Admin email and password are required.' });
    }

    const row = await queryOne('SELECT * FROM users WHERE LOWER(email) = LOWER(?)', [email]);
    if (!row || row.role !== 'admin' || !verifyPassword(password, row.password_hash)) {
      metric('auth.login', 1, { outcome: 'invalid_credentials', role: 'admin' });
      return res.status(401).json({ error: 'Invalid administrator credentials.' });
    }

    const { token } = await createSession(row.id);
    const user = {
      id: row.id,
      name: row.name,
      email: row.email,
      phone: row.phone,
      role: row.role,
      created_at: row.created_at,
    };

    metric('auth.login', 1, { outcome: 'success', role: 'admin' });
    res.json({ token, user });
  })
);

// Allow Admin to change their email/password from inside Admin Panel
router.post(
  '/admin/change-password',
  requireAdmin,
  asyncHandler(async (req, res) => {
    const currentPassword = String(req.body.currentPassword || '');
    const newPassword = String(req.body.newPassword || '');
    const newEmail = String(req.body.newEmail || '').trim().toLowerCase();

    if (newPassword.length < 8) {
      return res.status(400).json({ error: 'New admin password must be at least 8 characters.' });
    }

    const row = await queryOne('SELECT * FROM users WHERE id = ?', [req.user.id]);
    if (!row || !verifyPassword(currentPassword, row.password_hash)) {
      return res.status(401).json({ error: 'Current password is incorrect.' });
    }

    let updatedEmail = row.email;
    if (newEmail && newEmail !== row.email) {
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(newEmail)) {
        return res.status(400).json({ error: 'Enter a valid email address.' });
      }
      const taken = await queryOne('SELECT id FROM users WHERE LOWER(email) = LOWER(?) AND id != ?', [
        newEmail,
        row.id,
      ]);
      if (taken) {
        return res.status(409).json({ error: 'That email is already in use.' });
      }
      updatedEmail = newEmail;
    }

    await execute('UPDATE users SET email = ?, password_hash = ? WHERE id = ?', [
      updatedEmail,
      hashPassword(newPassword),
      row.id,
    ]);

    // Revoke all other admin sessions for security
    await execute('DELETE FROM sessions WHERE user_id = ? AND token != ?', [row.id, req.token]);

    res.json({ ok: true, email: updatedEmail, message: 'Admin credentials updated successfully.' });
  })
);

router.post(
  '/logout',
  requireAuth,
  asyncHandler(async (req, res) => {
    await execute('DELETE FROM sessions WHERE token = ?', [req.token]);
    res.json({ ok: true });
  })
);

router.get('/me', requireAuth, (req, res) => {
  res.json({ user: req.user });
});

module.exports = router;
