const express = require('express');
const { queryAll, queryOne } = require('../db');
const asyncHandler = require('../utils/asyncHandler');
const { formatDrink } = require('../utils/orderHelpers');

const router = express.Router();

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const { category, millet, search, featured } = req.query;
    let sql = 'SELECT * FROM drinks WHERE 1=1';
    const params = [];

    if (category && category !== 'All') {
      sql += ' AND category = ?';
      params.push(String(category));
    }
    if (millet && millet !== 'All') {
      sql += ' AND LOWER(millet_type) LIKE LOWER(?)';
      params.push(`%${String(millet)}%`);
    }
    if (featured === 'true') {
      sql += ' AND is_featured = 1';
    }
    if (search) {
      const q = `%${String(search).trim()}%`;
      sql +=
        ' AND (LOWER(name) LIKE LOWER(?) OR LOWER(kannada_name) LIKE LOWER(?) OR LOWER(millet_type) LIKE LOWER(?) OR LOWER(short_desc) LIKE LOWER(?) OR LOWER(ingredients) LIKE LOWER(?))';
      params.push(q, q, q, q, q);
    }

    sql += ' ORDER BY is_featured DESC, id ASC';
    const rows = await queryAll(sql, params);
    res.json({ drinks: rows.map(formatDrink) });
  })
);

router.get(
  '/categories',
  asyncHandler(async (req, res) => {
    const [catRows, milletRows] = await Promise.all([
      queryAll('SELECT DISTINCT category FROM drinks ORDER BY category ASC'),
      queryAll('SELECT DISTINCT millet_type FROM drinks ORDER BY millet_type ASC'),
    ]);
    const categories = catRows.map((r) => r.category);
    const millets = milletRows.map((r) => r.millet_type);
    res.json({ categories, millets });
  })
);

router.get(
  '/:id',
  asyncHandler(async (req, res) => {
    const raw = req.params.id;
    const row = /^\d+$/.test(raw)
      ? await queryOne('SELECT * FROM drinks WHERE id = ?', [Number(raw)])
      : await queryOne('SELECT * FROM drinks WHERE slug = ?', [raw]);

    if (!row) {
      return res.status(404).json({ error: 'Drink not found.' });
    }
    res.json({ drink: formatDrink(row) });
  })
);

module.exports = router;
