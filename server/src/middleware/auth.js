const { queryOne, execute } = require('../db');

function extractToken(req) {
  const header = req.headers.authorization || '';
  if (header.startsWith('Bearer ')) {
    return header.slice(7).trim();
  }
  return null;
}

async function getUserFromToken(token) {
  if (!token) return null;
  const row = await queryOne(
    `
    SELECT u.id, u.name, u.email, u.phone, u.role, u.created_at, s.expires_at
    FROM sessions s
    JOIN users u ON u.id = s.user_id
    WHERE s.token = ?
  `,
    [token]
  );

  if (!row) return null;
  if (new Date(row.expires_at).getTime() < Date.now()) {
    await execute('DELETE FROM sessions WHERE token = ?', [token]);
    return null;
  }
  const { expires_at, ...user } = row;
  return user;
}

async function requireAuth(req, res, next) {
  try {
    const token = extractToken(req);
    const user = await getUserFromToken(token);
    if (!user) {
      return res.status(401).json({ error: 'Please log in to continue.' });
    }
    req.user = user;
    req.token = token;
    next();
  } catch (err) {
    next(err);
  }
}

async function requireAdmin(req, res, next) {
  await requireAuth(req, res, () => {
    if (req.user.role !== 'admin') {
      return res.status(403).json({ error: 'Admin access required.' });
    }
    next();
  });
}

module.exports = {
  extractToken,
  getUserFromToken,
  requireAuth,
  requireAdmin,
};
