const crypto = require('node:crypto');
const express = require('express');
const { db, hashPassword, verifyPassword } = require('../db');
const { requireAuth, requireAdmin } = require('../middleware/auth');

const router = express.Router();

function createSession(userId) {
  const token = crypto.randomBytes(32).toString('hex');
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
  db.prepare(`
    INSERT INTO sessions (token, user_id, expires_at)
    VALUES (?, ?, ?)
  `).run(token, userId, expiresAt);
  return { token, expiresAt };
}

router.post('/register', (req, res) => {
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

  const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
  if (existing) {
    return res.status(409).json({ error: 'An account with this email already exists.' });
  }

  const result = db.prepare(`
    INSERT INTO users (name, email, phone, password_hash, role)
    VALUES (?, ?, ?, ?, 'customer')
  `).run(name, email, phone, hashPassword(password));

  const userId = Number(result.lastInsertRowid);
  const { token } = createSession(userId);
  const user = db.prepare('SELECT id, name, email, phone, role, created_at FROM users WHERE id = ?').get(userId);

  res.status(201).json({ token, user });
});

// Customer login portal (separate from Admin portal)
router.post('/login', (req, res) => {
  const email = String(req.body.email || '').trim().toLowerCase();
  const password = String(req.body.password || '');

  if (!email || !password) {
    return res.status(400).json({ error: 'Email and password are required.' });
  }

  const row = db.prepare('SELECT * FROM users WHERE email = ?').get(email);
  if (!row || !verifyPassword(password, row.password_hash)) {
    return res.status(401).json({ error: 'Invalid email or password.' });
  }

  // Strictly separate Admin credentials from customer login portal
  if (row.role === 'admin') {
    return res.status(403).json({
      error: 'Administrator accounts must sign in through the separate Admin Portal (/admin/login).',
    });
  }

  const { token } = createSession(row.id);
  const user = {
    id: row.id,
    name: row.name,
    email: row.email,
    phone: row.phone,
    role: row.role,
    created_at: row.created_at,
  };

  res.json({ token, user });
});

// Dedicated Admin-only login endpoint
router.post('/admin/login', (req, res) => {
  const email = String(req.body.email || '').trim().toLowerCase();
  const password = String(req.body.password || '');

  if (!email || !password) {
    return res.status(400).json({ error: 'Admin email and password are required.' });
  }

  const row = db.prepare('SELECT * FROM users WHERE email = ?').get(email);
  if (!row || row.role !== 'admin' || !verifyPassword(password, row.password_hash)) {
    return res.status(401).json({ error: 'Invalid administrator credentials.' });
  }

  const { token } = createSession(row.id);
  const user = {
    id: row.id,
    name: row.name,
    email: row.email,
    phone: row.phone,
    role: row.role,
    created_at: row.created_at,
  };

  res.json({ token, user });
});

// Allow Admin to change their email/password from inside Admin Panel
router.post('/admin/change-password', requireAdmin, (req, res) => {
  const currentPassword = String(req.body.currentPassword || '');
  const newPassword = String(req.body.newPassword || '');
  const newEmail = String(req.body.newEmail || '').trim().toLowerCase();

  if (newPassword.length < 8) {
    return res.status(400).json({ error: 'New admin password must be at least 8 characters.' });
  }

  const row = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);
  if (!row || !verifyPassword(currentPassword, row.password_hash)) {
    return res.status(401).json({ error: 'Current password is incorrect.' });
  }

  let updatedEmail = row.email;
  if (newEmail && newEmail !== row.email) {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(newEmail)) {
      return res.status(400).json({ error: 'Enter a valid email address.' });
    }
    const taken = db.prepare('SELECT id FROM users WHERE email = ? AND id != ?').get(newEmail, row.id);
    if (taken) {
      return res.status(409).json({ error: 'That email is already in use.' });
    }
    updatedEmail = newEmail;
  }

  db.prepare('UPDATE users SET email = ?, password_hash = ? WHERE id = ?').run(
    updatedEmail,
    hashPassword(newPassword),
    row.id
  );

  // Revoke all other admin sessions for security
  db.prepare('DELETE FROM sessions WHERE user_id = ? AND token != ?').run(row.id, req.token);

  res.json({ ok: true, email: updatedEmail, message: 'Admin credentials updated successfully.' });
});

router.post('/logout', requireAuth, (req, res) => {
  db.prepare('DELETE FROM sessions WHERE token = ?').run(req.token);
  res.json({ ok: true });
});

router.get('/me', requireAuth, (req, res) => {
  res.json({ user: req.user });
});

module.exports = router;
