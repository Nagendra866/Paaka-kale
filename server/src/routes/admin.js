const express = require('express');
const { metric } = require('@vercel/functions');
const { queryAll, queryOne, execute, sqlNow } = require('../db');
const { requireAdmin } = require('../middleware/auth');
const asyncHandler = require('../utils/asyncHandler');
const {
  STATUS_META,
  VALID_STATUSES,
  formatPaymentSettings,
  hydrateOrder,
  formatDrink,
} = require('../utils/orderHelpers');
const {
  MAX_OTP_ATTEMPTS,
  verifyOtpHash,
  formatOtpSettingsSafe,
  dispatchDeliveryOtp,
  sendViaEmail,
  sendViaWhatsApp,
  sendViaSms,
  generateOtpCode,
} = require('../utils/otpService');

const router = express.Router();

router.use(requireAdmin);

function getOtpSettingsRow() {
  return queryOne('SELECT * FROM otp_settings WHERE id = 1');
}

router.get(
  '/stats',
  asyncHandler(async (req, res) => {
    const [totalOrdersRow, paidRevenueRow, pendingVerificationsRow, byStatusRows, totalCustomersRow, topDrinksRows] =
      await Promise.all([
        queryOne('SELECT COUNT(*) as c FROM orders'),
        queryOne("SELECT COALESCE(SUM(total_amount), 0) as s FROM orders WHERE payment_status = 'paid' AND status != 'cancelled'"),
        queryOne("SELECT COUNT(*) as c FROM payments WHERE verification_status = 'pending_verification'"),
        queryAll('SELECT status, COUNT(*) as c FROM orders GROUP BY status'),
        queryOne("SELECT COUNT(*) as c FROM users WHERE role = 'customer'"),
        queryAll(`
          SELECT drink_name AS "drinkName", SUM(quantity) AS "unitsSold", SUM(line_total) AS revenue
          FROM order_items oi
          JOIN orders o ON o.id = oi.order_id
          WHERE o.status != 'cancelled'
          GROUP BY drink_name
          ORDER BY "unitsSold" DESC
          LIMIT 5
        `),
      ]);

    const statusCounts = {
      pending_payment: 0,
      confirmed: 0,
      preparing: 0,
      out_for_delivery: 0,
      delivered: 0,
      cancelled: 0,
    };
    for (const r of byStatusRows) {
      statusCounts[r.status] = Number(r.c);
    }

    res.json({
      totalOrders: Number(totalOrdersRow?.c || 0),
      paidRevenue: Number(paidRevenueRow?.s || 0),
      pendingVerifications: Number(pendingVerificationsRow?.c || 0),
      totalCustomers: Number(totalCustomersRow?.c || 0),
      statusCounts,
      topDrinks: topDrinksRows.map((d) => ({
        drinkName: d.drinkName,
        unitsSold: Number(d.unitsSold || 0),
        revenue: Number(d.revenue || 0),
      })),
    });
  })
);

router.get(
  '/orders',
  asyncHandler(async (req, res) => {
    const { status, search } = req.query;
    let sql = `
      SELECT o.*
      FROM orders o
      JOIN users u ON u.id = o.user_id
      WHERE 1=1
    `;
    const params = [];

    if (status && status !== 'all' && VALID_STATUSES.includes(status)) {
      sql += ' AND o.status = ?';
      params.push(status);
    }
    if (search) {
      const q = `%${String(search).trim()}%`;
      sql +=
        ' AND (LOWER(o.order_number) LIKE LOWER(?) OR LOWER(u.name) LIKE LOWER(?) OR LOWER(o.delivery_name) LIKE LOWER(?) OR LOWER(o.delivery_phone) LIKE LOWER(?) OR LOWER(o.delivery_address) LIKE LOWER(?))';
      params.push(q, q, q, q, q);
    }

    sql += ' ORDER BY o.id DESC';
    const rows = await queryAll(sql, params);
    // SECURITY: hydrateOrder NEVER includes plaintext OTP
    const orders = await Promise.all(rows.map((r) => hydrateOrder(r)));
    res.json({ orders });
  })
);

// Verify a customer's direct UPI / Bank Transfer UTR payment inside Admin Panel
router.post(
  '/orders/:id/verify-payment',
  asyncHandler(async (req, res) => {
    const orderId = Number(req.params.id);
    const action = req.body.action === 'reject' ? 'reject' : 'approve';
    const note = String(req.body.note || '').trim();

    const existing = await queryOne('SELECT * FROM orders WHERE id = ?', [orderId]);
    if (!existing) {
      return res.status(404).json({ error: 'Order not found.' });
    }

    const nowSql = sqlNow();
    const latestPayment = await queryOne(
      'SELECT * FROM payments WHERE order_id = ? ORDER BY id DESC LIMIT 1',
      [orderId]
    );

    if (action === 'approve') {
      if (latestPayment) {
        await execute("UPDATE payments SET status = 'success', verification_status = 'verified' WHERE id = ?", [
          latestPayment.id,
        ]);
      }
      await execute("UPDATE orders SET payment_status = 'paid', status = 'confirmed', updated_at = ? WHERE id = ?", [
        nowSql,
        orderId,
      ]);
      await execute(
        `
        INSERT INTO order_status_history (order_id, status, title, note, updated_by, created_at)
        VALUES (?, 'confirmed', 'Bank Payment Verified', ?, ?, ?)
      `,
        [
          orderId,
          note ||
            `Admin confirmed receipt of ₹${existing.total_amount} in bank account${
              latestPayment?.utr_number ? ` (UTR: ${latestPayment.utr_number})` : ''
            }.`,
          req.user.name,
          nowSql,
        ]
      );
    } else {
      if (latestPayment) {
        await execute("UPDATE payments SET status = 'failed', verification_status = 'rejected' WHERE id = ?", [
          latestPayment.id,
        ]);
      }
      await execute(
        "UPDATE orders SET payment_status = 'failed', status = 'pending_payment', updated_at = ? WHERE id = ?",
        [nowSql, orderId]
      );
      await execute(
        `
        INSERT INTO order_status_history (order_id, status, title, note, updated_by, created_at)
        VALUES (?, 'pending_payment', 'Payment Not Found', ?, ?, ?)
      `,
        [
          orderId,
          note || 'Payment reference could not be verified in our bank statement. Please re-submit.',
          req.user.name,
          nowSql,
        ]
      );
    }

    metric('payments.verified', 1, { action });
    const updated = await hydrateOrder(await queryOne('SELECT * FROM orders WHERE id = ?', [orderId]));
    res.json({ order: updated });
  })
);

// Automatically generate a hidden 6-digit OTP & send it privately via Email / WhatsApp / SMS
router.post(
  '/orders/:id/generate-otp',
  asyncHandler(async (req, res) => {
    const orderId = Number(req.params.id);
    const preferredChannel = String(req.body.channel || 'auto').toLowerCase();

    const existing = await queryOne('SELECT * FROM orders WHERE id = ?', [orderId]);
    if (!existing) {
      return res.status(404).json({ error: 'Order not found.' });
    }
    if (existing.status === 'delivered') {
      return res.status(400).json({ error: 'Order is already delivered.' });
    }
    if (existing.status === 'cancelled') {
      return res.status(400).json({ error: 'Cannot generate OTP for a cancelled order.' });
    }

    const hydrated = await hydrateOrder(existing);
    const otpSettings = await getOtpSettingsRow();
    const result = await dispatchDeliveryOtp({
      order: hydrated,
      otpSettings,
      preferredChannel,
    });

    const nowSql = sqlNow();

    await execute(
      `
      UPDATE orders
      SET delivery_otp = NULL,
          delivery_otp_hash = ?,
          delivery_otp_expires_at = ?,
          delivery_otp_attempts = 0,
          delivery_otp_channel = ?,
          delivery_otp_sent_to = ?,
          delivery_otp_status = ?,
          delivery_otp_generated_at = ?,
          updated_at = ?
      WHERE id = ?
    `,
      [
        result.otpHash,
        result.expiresAt,
        result.channelSummary,
        result.maskedSummary,
        result.status,
        nowSql,
        nowSql,
        orderId,
      ]
    );

    const histNote =
      result.status === 'sent'
        ? `Hidden 6-digit OTP automatically sent privately to customer (${result.maskedSummary}).`
        : result.status === 'failed'
        ? `OTP generated but delivery failed (${result.errors.join('; ')}). Check Admin → OTP Delivery settings.`
        : `Hidden 6-digit OTP generated (${result.maskedSummary}). Configure live Email / WhatsApp / SMS in Admin → OTP Delivery to auto-deliver.`;

    await execute(
      `
      INSERT INTO order_status_history (order_id, status, title, note, updated_by, created_at)
      VALUES (?, ?, ?, ?, ?, ?)
    `,
      [
        orderId,
        existing.status,
        result.status === 'sent' ? 'Delivery OTP Sent' : 'Delivery OTP Generated',
        histNote,
        req.user.name,
        nowSql,
      ]
    );

    metric('otp.dispatched', 1, { status: result.status });
    const updated = await hydrateOrder(await queryOne('SELECT * FROM orders WHERE id = ?', [orderId]));
    // SECURITY: NEVER return plaintext OTP!
    res.json({
      order: updated,
      dispatch: {
        status: result.status,
        channels: result.sentChannels,
        maskedTo: result.maskedSummary,
        expiresAt: result.expiresAt,
        errors: result.errors,
      },
    });
  })
);

// Strictly verify customer's 6-digit OTP against salted scrypt hash before marking Delivered
router.post(
  '/orders/:id/verify-delivery-otp',
  asyncHandler(async (req, res) => {
    const orderId = Number(req.params.id);
    const enteredOtp = String(req.body.otp || '').trim();
    const note = String(req.body.note || '').trim();

    const existing = await queryOne('SELECT * FROM orders WHERE id = ?', [orderId]);
    if (!existing) {
      return res.status(404).json({ error: 'Order not found.' });
    }
    if (!existing.delivery_otp_hash) {
      return res.status(400).json({ error: 'Generate & send a Delivery OTP to the customer first.' });
    }
    if (
      existing.delivery_otp_expires_at &&
      new Date(existing.delivery_otp_expires_at).getTime() < Date.now()
    ) {
      return res.status(400).json({ error: 'OTP has expired. Please send a fresh OTP to the customer.' });
    }
    if ((Number(existing.delivery_otp_attempts) || 0) >= MAX_OTP_ATTEMPTS) {
      metric('orders.delivered', 1, { outcome: 'locked' });
      return res.status(429).json({
        error: 'Too many invalid attempts. Regenerate & resend a new OTP to unlock verification.',
      });
    }

    if (!verifyOtpHash(enteredOtp, existing.delivery_otp_hash)) {
      const attempts = (Number(existing.delivery_otp_attempts) || 0) + 1;
      await execute('UPDATE orders SET delivery_otp_attempts = ? WHERE id = ?', [attempts, orderId]);
      const left = Math.max(0, MAX_OTP_ATTEMPTS - attempts);
      metric('orders.delivered', 1, { outcome: 'invalid_otp' });
      return res.status(400).json({
        error:
          left > 0
            ? `Incorrect OTP. ${left} attempt(s) remaining before OTP locks.`
            : 'OTP locked after 5 failed attempts. Please send a new OTP.',
      });
    }

    const nowSql = sqlNow();
    await execute(
      `
      UPDATE orders
      SET status = 'delivered',
          delivery_otp = NULL,
          delivery_otp_hash = NULL,
          delivery_otp_attempts = 0,
          delivery_otp_verified_at = ?,
          updated_at = ?
      WHERE id = ?
    `,
      [nowSql, nowSql, orderId]
    );

    await execute(
      `
      INSERT INTO order_status_history (order_id, status, title, note, updated_by, created_at)
      VALUES (?, 'delivered', 'Delivered (OTP Verified)', ?, ?, ?)
    `,
      [
        orderId,
        note || 'Customer provided valid hidden OTP. Order handed over safely!',
        req.user.name,
        nowSql,
      ]
    );

    metric('orders.delivered', 1, { outcome: 'verified' });
    const updated = await hydrateOrder(await queryOne('SELECT * FROM orders WHERE id = ?', [orderId]));
    res.json({ order: updated });
  })
);

router.patch(
  '/orders/:id/status',
  asyncHandler(async (req, res) => {
    const orderId = Number(req.params.id);
    const nextStatus = String(req.body.status || '').trim();
    const note = String(req.body.note || '').trim();
    const otpInput = String(req.body.otp || '').trim();
    const preferredChannel = String(req.body.channel || 'auto').toLowerCase();

    if (!VALID_STATUSES.includes(nextStatus)) {
      return res.status(400).json({ error: 'Invalid order status.' });
    }

    const existing = await queryOne('SELECT * FROM orders WHERE id = ?', [orderId]);
    if (!existing) {
      return res.status(404).json({ error: 'Order not found.' });
    }

    // HARD SECURITY GATE: Cannot mark delivered without verifying hashed OTP!
    if (nextStatus === 'delivered') {
      if (!existing.delivery_otp_hash) {
        return res.status(400).json({
          error: 'Delivery OTP required! Move the order to Out for Delivery or send an OTP first.',
          otpRequired: true,
        });
      }
      if (
        existing.delivery_otp_expires_at &&
        new Date(existing.delivery_otp_expires_at).getTime() < Date.now()
      ) {
        return res.status(400).json({ error: 'OTP expired. Resend a new OTP first.', otpRequired: true });
      }
      if ((Number(existing.delivery_otp_attempts) || 0) >= MAX_OTP_ATTEMPTS) {
        metric('orders.delivered', 1, { outcome: 'locked' });
        return res.status(429).json({
          error: 'OTP locked after too many wrong attempts. Resend a fresh OTP.',
          otpRequired: true,
        });
      }
      if (!verifyOtpHash(otpInput, existing.delivery_otp_hash)) {
        const attempts = (Number(existing.delivery_otp_attempts) || 0) + 1;
        await execute('UPDATE orders SET delivery_otp_attempts = ? WHERE id = ?', [attempts, orderId]);
        metric('orders.delivered', 1, { outcome: 'invalid_otp' });
        return res.status(400).json({
          error: 'Invalid 6-digit OTP. Ask the customer for the code sent to their Email/WhatsApp/SMS.',
          otpRequired: true,
        });
      }
    }

    const nowSql = sqlNow();
    const meta = STATUS_META[nextStatus];
    let historyNote = note || meta.description;
    let dispatchInfo = null;

    if (nextStatus === 'out_for_delivery' && !existing.delivery_otp_hash) {
      const hydrated = await hydrateOrder(existing);
      const result = await dispatchDeliveryOtp({
        order: hydrated,
        otpSettings: await getOtpSettingsRow(),
        preferredChannel,
      });
      dispatchInfo = {
        status: result.status,
        channels: result.sentChannels,
        maskedTo: result.maskedSummary,
        errors: result.errors,
      };
      metric('otp.dispatched', 1, { status: result.status });

      await execute(
        `
        UPDATE orders
        SET status = 'out_for_delivery',
            delivery_otp = NULL,
            delivery_otp_hash = ?,
            delivery_otp_expires_at = ?,
            delivery_otp_attempts = 0,
            delivery_otp_channel = ?,
            delivery_otp_sent_to = ?,
            delivery_otp_status = ?,
            delivery_otp_generated_at = ?,
            updated_at = ?
        WHERE id = ?
      `,
        [
          result.otpHash,
          result.expiresAt,
          result.channelSummary,
          result.maskedSummary,
          result.status,
          nowSql,
          nowSql,
          orderId,
        ]
      );

      historyNote =
        result.status === 'sent'
          ? `${note ? `${note} — ` : ''}Hidden OTP automatically sent to customer (${result.maskedSummary}).`
          : `${note ? `${note} — ` : ''}Order dispatched! Hidden OTP generated (${result.maskedSummary}).`;
    } else if (nextStatus === 'delivered') {
      await execute(
        `
        UPDATE orders
        SET status = 'delivered',
            delivery_otp = NULL,
            delivery_otp_hash = NULL,
            delivery_otp_attempts = 0,
            delivery_otp_verified_at = ?,
            updated_at = ?
        WHERE id = ?
      `,
        [nowSql, nowSql, orderId]
      );
      metric('orders.delivered', 1, { outcome: 'verified' });
      historyNote = note || 'Customer OTP verified. Delivered safely!';
    } else {
      await execute('UPDATE orders SET status = ?, updated_at = ? WHERE id = ?', [
        nextStatus,
        nowSql,
        orderId,
      ]);
    }

    await execute(
      `
      INSERT INTO order_status_history (order_id, status, title, note, updated_by, created_at)
      VALUES (?, ?, ?, ?, ?, ?)
    `,
      [
        orderId,
        nextStatus,
        nextStatus === 'delivered' ? 'Delivered (OTP Verified)' : meta.title,
        historyNote,
        req.user.name,
        nowSql,
      ]
    );

    const updated = await hydrateOrder(await queryOne('SELECT * FROM orders WHERE id = ?', [orderId]));
    res.json({ order: updated, dispatch: dispatchInfo });
  })
);

// Admin Bank & Payment Settings
router.get(
  '/settings/payment',
  asyncHandler(async (req, res) => {
    const row = await queryOne('SELECT * FROM payment_settings WHERE id = 1');
    res.json({ settings: formatPaymentSettings(row) });
  })
);

router.put(
  '/settings/payment',
  asyncHandler(async (req, res) => {
    const businessName = String(req.body.businessName || 'Paka Kale Wellness Drinks').trim();
    const upiId = String(req.body.upiId || '').trim();
    const bankName = String(req.body.bankName || '').trim();
    const accountHolder = String(req.body.accountHolder || '').trim();
    const accountNumber = String(req.body.accountNumber || '').trim();
    const ifscCode = String(req.body.ifscCode || '').trim().toUpperCase();
    const branch = String(req.body.branch || '').trim();
    const enableDirectUpi = req.body.enableDirectUpi ? 1 : 0;
    const enableBankTransfer = req.body.enableBankTransfer ? 1 : 0;
    const enableDemoGateway = req.body.enableDemoGateway ? 1 : 0;
    const gatewayProvider = String(req.body.gatewayProvider || 'razorpay').trim();
    const instructions = String(req.body.instructions || '').trim();

    if (upiId && !upiId.includes('@')) {
      return res.status(400).json({ error: 'Please enter a valid UPI ID (e.g., pakakale@okaxis).' });
    }
    if (ifscCode && !/^[A-Z]{4}0[A-Z0-9]{6}$/.test(ifscCode)) {
      return res.status(400).json({
        error: 'Enter a valid 11-character Indian IFSC code (e.g., HDFC0001234).',
      });
    }

    await execute(
      `
      UPDATE payment_settings
      SET business_name = ?,
          upi_id = ?,
          bank_name = ?,
          account_holder = ?,
          account_number = ?,
          ifsc_code = ?,
          branch = ?,
          enable_direct_upi = ?,
          enable_bank_transfer = ?,
          enable_demo_gateway = ?,
          gateway_provider = ?,
          instructions = ?,
          updated_at = ?
      WHERE id = 1
    `,
      [
        businessName,
        upiId,
        bankName,
        accountHolder,
        accountNumber,
        ifscCode,
        branch,
        enableDirectUpi,
        enableBankTransfer,
        enableDemoGateway,
        gatewayProvider,
        instructions,
        sqlNow(),
      ]
    );

    const row = await queryOne('SELECT * FROM payment_settings WHERE id = 1');
    res.json({ settings: formatPaymentSettings(row) });
  })
);

// Admin Auto-OTP Messaging Settings (Email SMTP / WhatsApp Cloud API / SMS)
router.get(
  '/settings/otp',
  asyncHandler(async (req, res) => {
    res.json({ settings: formatOtpSettingsSafe(await getOtpSettingsRow()) });
  })
);

router.put(
  '/settings/otp',
  asyncHandler(async (req, res) => {
    const existing = await getOtpSettingsRow();
    const b = req.body || {};

    let smtpPass =
      typeof b.smtpPass === 'string' && b.smtpPass.trim() ? b.smtpPass.trim() : existing.smtp_pass;
    const compactSmtpPass = smtpPass.replace(/\s+/g, '');
    if (compactSmtpPass.length === 16 && /^[a-z]+$/i.test(compactSmtpPass)) {
      smtpPass = compactSmtpPass;
    }
    const waToken =
      typeof b.waAccessToken === 'string' && b.waAccessToken.trim()
        ? b.waAccessToken.trim()
        : existing.wa_access_token;
    const fast2smsKey =
      typeof b.fast2smsApiKey === 'string' && b.fast2smsApiKey.trim()
        ? b.fast2smsApiKey.trim()
        : existing.fast2sms_api_key;
    const twilioToken =
      typeof b.twilioAuthToken === 'string' && b.twilioAuthToken.trim()
        ? b.twilioAuthToken.trim()
        : existing.twilio_auth_token;

    await execute(
      `
      UPDATE otp_settings
      SET default_channel = ?,
          otp_expiry_minutes = ?,
          enable_email = ?,
          smtp_host = ?,
          smtp_port = ?,
          smtp_user = ?,
          smtp_pass = ?,
          smtp_from_name = ?,
          enable_whatsapp = ?,
          wa_phone_number_id = ?,
          wa_access_token = ?,
          wa_template_name = ?,
          enable_sms = ?,
          sms_provider = ?,
          fast2sms_api_key = ?,
          twilio_account_sid = ?,
          twilio_auth_token = ?,
          twilio_from_number = ?,
          updated_at = ?
      WHERE id = 1
    `,
      [
        String(b.defaultChannel || 'auto'),
        Math.max(5, Math.min(180, Number(b.otpExpiryMinutes) || 30)),
        b.enableEmail ? 1 : 0,
        String(b.smtpHost || 'smtp.gmail.com').trim(),
        Number(b.smtpPort) || 587,
        String(b.smtpUser || '').trim(),
        smtpPass,
        String(b.smtpFromName || 'Paka Kale Wellness Drinks').trim(),
        b.enableWhatsapp ? 1 : 0,
        String(b.waPhoneNumberId || '').trim(),
        waToken,
        String(b.waTemplateName || '').trim(),
        b.enableSms ? 1 : 0,
        b.smsProvider === 'twilio' ? 'twilio' : 'fast2sms',
        fast2smsKey,
        String(b.twilioAccountSid || '').trim(),
        twilioToken,
        String(b.twilioFromNumber || '').trim(),
        sqlNow(),
      ]
    );

    res.json({ settings: formatOtpSettingsSafe(await getOtpSettingsRow()) });
  })
);

// Send a live test OTP message to verify Email / WhatsApp / SMS config
router.post(
  '/settings/otp/test',
  asyncHandler(async (req, res) => {
    const channel = String(req.body.channel || 'email').toLowerCase();
    const target = String(req.body.target || '').trim();
    const settings = await getOtpSettingsRow();
    const testCode = generateOtpCode();

    try {
      let info;
      if (channel === 'email') {
        if (!settings.smtp_user || !settings.smtp_pass) {
          return res.status(400).json({ error: 'Save your Gmail/SMTP email & App Password first.' });
        }
        info = await sendViaEmail(settings, {
          toEmail: target || settings.smtp_user,
          customerName: req.user.name,
          orderNumber: 'PK-TEST-OTP',
          otp: testCode,
          expiryMinutes: 10,
        });
      } else if (channel === 'whatsapp') {
        if (!settings.wa_phone_number_id || !settings.wa_access_token) {
          return res.status(400).json({ error: 'Save your WhatsApp Cloud API credentials first.' });
        }
        info = await sendViaWhatsApp(settings, {
          toPhone: target,
          orderNumber: 'PK-TEST-OTP',
          otp: testCode,
          expiryMinutes: 10,
        });
      } else if (channel === 'sms') {
        info = await sendViaSms(settings, {
          toPhone: target,
          orderNumber: 'PK-TEST-OTP',
          otp: testCode,
          expiryMinutes: 10,
        });
      } else {
        return res.status(400).json({ error: 'Choose email, whatsapp, or sms.' });
      }
      res.json({ ok: true, message: `Test OTP sent privately via ${channel.toUpperCase()} to ${info.maskedTo}.` });
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  })
);

router.get(
  '/drinks',
  asyncHandler(async (req, res) => {
    const rows = await queryAll('SELECT * FROM drinks ORDER BY id ASC');
    res.json({ drinks: rows.map(formatDrink) });
  })
);

router.patch(
  '/drinks/:id',
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const existing = await queryOne('SELECT * FROM drinks WHERE id = ?', [id]);
    if (!existing) {
      return res.status(404).json({ error: 'Drink not found.' });
    }

    const inStock = req.body.inStock !== undefined ? (req.body.inStock ? 1 : 0) : existing.in_stock;
    const price =
      req.body.price !== undefined
        ? Math.max(20, Math.floor(Number(req.body.price) || existing.price))
        : existing.price;

    await execute('UPDATE drinks SET in_stock = ?, price = ? WHERE id = ?', [inStock, price, id]);
    const updated = await queryOne('SELECT * FROM drinks WHERE id = ?', [id]);
    res.json({ drink: formatDrink(updated) });
  })
);

module.exports = router;
