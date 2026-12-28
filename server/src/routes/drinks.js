const express = require('express');
const { db } = require('../db');
const { formatDrink } = require('../utils/orderHelpers');

const router = express.Router();

router.get('/', (req, res) => {
  const { category, millet, search, featured } = req.query;
  let sql = 'SELECT * FROM drinks WHERE 1=1';
  const params = [];

  if (category && category !== 'All') {
    sql += ' AND category = ?';
    params.push(String(category));
  }
  if (millet && millet !== 'All') {
    sql += ' AND millet_type LIKE ?';
    params.push(`%${String(millet)}%`);
  }
  if (featured === 'true') {
    sql += ' AND is_featured = 1';
  }
  if (search) {
    const q = `%${String(search).trim()}%`;
    sql += ' AND (name LIKE ? OR kannada_name LIKE ? OR millet_type LIKE ? OR short_desc LIKE ? OR ingredients LIKE ?)';
    params.push(q, q, q, q, q);
  }

  sql += ' ORDER BY is_featured DESC, id ASC';
  const rows = db.prepare(sql).all(...params);
  res.json({ drinks: rows.map(formatDrink) });
});

router.get('/categories', (req, res) => {
  const categories = db.prepare('SELECT DISTINCT category FROM drinks ORDER BY category ASC').all().map((r) => r.category);
  const millets = db.prepare('SELECT DISTINCT millet_type FROM drinks ORDER BY millet_type ASC').all().map((r) => r.millet_type);
  res.json({ categories, millets });
});

router.get('/:id', (req, res) => {
  const raw = req.params.id;
  const row = /^\d+$/.test(raw)
    ? db.prepare('SELECT * FROM drinks WHERE id = ?').get(Number(raw))
    : db.prepare('SELECT * FROM drinks WHERE slug = ?').get(raw);

  if (!row) {
    return res.status(404).json({ error: 'Drink not found.' });
  }
  res.json({ drink: formatDrink(row) });
});

module.exports = router;
