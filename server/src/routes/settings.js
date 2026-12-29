const express = require('express');
const { queryOne } = require('../db');
const asyncHandler = require('../utils/asyncHandler');
const { formatPaymentSettings } = require('../utils/orderHelpers');

const router = express.Router();

// Public read-only endpoint returning merchant UPI / bank transfer details configured by Admin
router.get(
  '/payment',
  asyncHandler(async (req, res) => {
    const row = await queryOne('SELECT * FROM payment_settings WHERE id = 1');
    res.json({ settings: formatPaymentSettings(row) });
  })
);

module.exports = router;
