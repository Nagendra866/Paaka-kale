const express = require('express');
const { db } = require('../db');
const { formatPaymentSettings } = require('../utils/orderHelpers');

const router = express.Router();

// Public read-only endpoint returning merchant UPI / bank transfer details configured by Admin
router.get('/payment', (req, res) => {
  const row = db.prepare('SELECT * FROM payment_settings WHERE id = 1').get();
  res.json({ settings: formatPaymentSettings(row) });
});

module.exports = router;
