const express = require('express');
const { metric } = require('@vercel/functions');
const { queryAll, queryOne, execute, insertAndGetId, sqlNow } = require('../db');
const { requireAuth } = require('../middleware/auth');
const asyncHandler = require('../utils/asyncHandler');
const {
  computeUnitPrice,
  generateOrderNumber,
  generateTransactionRef,
  hydrateOrder,
} = require('../utils/orderHelpers');

const router = express.Router();

// Create a new order (prices computed authoritatively from drinks table)
router.post(
  '/',
  requireAuth,
  asyncHandler(async (req, res) => {
    const startedAt = performance.now();
    const { items, delivery, orderNotes } = req.body;

    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ error: 'Your cart is empty.' });
    }

    const name = String(delivery?.name || req.user.name || '').trim();
    const phone = String(delivery?.phone || req.user.phone || '').trim();
    const address = String(delivery?.address || '').trim();
    const city = String(delivery?.city || 'Bengaluru').trim();
    const pincode = String(delivery?.pincode || '').trim();
    const slot = String(delivery?.slot || 'Express (35–45 mins)').trim();

    if (name.length < 2 || phone.length < 8 || address.length < 6 || !/^\d{6}$/.test(pincode)) {
      return res.status(400).json({
        error: 'Please enter a valid recipient name, phone number, full delivery address, and 6-digit pincode.',
      });
    }

    let subtotal = 0;
    const resolvedItems = [];

    for (const item of items) {
      const drinkId = Number(item.drinkId);
      const qty = Math.max(1, Math.min(20, Math.floor(Number(item.quantity) || 1)));
      const sizeLabel = String(item.sizeLabel || '250 ml');
      const sweetness = String(item.sweetness || 'Organic Jaggery');

      const drink = await queryOne('SELECT * FROM drinks WHERE id = ?', [drinkId]);
      if (!drink) {
        return res.status(400).json({ error: `Drink #${drinkId} was not found.` });
      }
      if (!drink.in_stock) {
        return res.status(400).json({ error: `${drink.name} is currently out of stock.` });
      }

      const unitPrice = computeUnitPrice(drink.price, sizeLabel);
      const lineTotal = unitPrice * qty;
      subtotal += lineTotal;

      resolvedItems.push({
        drink,
        sizeLabel,
        sweetness,
        unitPrice,
        qty,
        lineTotal,
      });
    }

    const deliveryFee = subtotal >= 299 ? 0 : 35;
    const gstAmount = Math.round(subtotal * 0.05);
    const totalAmount = subtotal + deliveryFee + gstAmount;
    const estimatedDelivery = new Date(Date.now() + 40 * 60 * 1000).toISOString();

    const lastRow = await queryOne('SELECT MAX(id) AS "maxId" FROM orders');
    const orderNumber = generateOrderNumber((Number(lastRow?.maxId) || 0) + 1);

    const orderId = await insertAndGetId(
      `
      INSERT INTO orders (
        order_number, user_id, status, payment_status, subtotal, delivery_fee,
        gst_amount, total_amount, delivery_name, delivery_phone, delivery_address,
        delivery_city, delivery_pincode, delivery_slot, order_notes, estimated_delivery
      ) VALUES (?, ?, 'pending_payment', 'pending', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `,
      [
        orderNumber,
        req.user.id,
        subtotal,
        deliveryFee,
        gstAmount,
        totalAmount,
        name,
        phone,
        address,
        city,
        pincode,
        slot,
        String(orderNotes || '').trim(),
        estimatedDelivery,
      ]
    );

    const insertItemSql = `
      INSERT INTO order_items (
        order_id, drink_id, drink_name, millet_type, size_label, sweetness,
        unit_price, quantity, line_total, image_url
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `;

    for (const r of resolvedItems) {
      await execute(insertItemSql, [
        orderId,
        r.drink.id,
        r.drink.name,
        r.drink.millet_type,
        r.sizeLabel,
        r.sweetness,
        r.unitPrice,
        r.qty,
        r.lineTotal,
        r.drink.image_url,
      ]);
    }

    await execute(
      `
      INSERT INTO order_status_history (order_id, status, title, note, updated_by)
      VALUES (?, 'pending_payment', 'Order Placed', 'Fresh Siridhanya order created. Ready for online payment.', ?)
    `,
      [orderId, req.user.name]
    );

    const created = await queryOne('SELECT * FROM orders WHERE id = ?', [orderId]);
    const hydrated = await hydrateOrder(created);
    metric('orders.created', 1, { outcome: 'success' });
    metric('orders.create_duration_ms', performance.now() - startedAt);
    res.status(201).json({ order: hydrated });
  })
);

// Process payment: Direct-to-Bank UPI, Direct Bank Transfer (NEFT/IMPS), or Demo Gateway
router.post(
  '/:id/pay',
  requireAuth,
  asyncHandler(async (req, res) => {
    const orderId = Number(req.params.id);
    const order = await queryOne('SELECT * FROM orders WHERE id = ?', [orderId]);

    if (!order) {
      return res.status(404).json({ error: 'Order not found.' });
    }
    if (order.user_id !== req.user.id && req.user.role !== 'admin') {
      return res.status(403).json({ error: 'Not authorized to pay for this order.' });
    }
    if (order.payment_status === 'paid') {
      return res.json({ order: await hydrateOrder(order), alreadyPaid: true });
    }
    if (order.status === 'cancelled') {
      return res.status(400).json({ error: 'Cannot pay for a cancelled order.' });
    }

    const method = String(req.body.method || '').toLowerCase();
    const allowed = ['direct_upi', 'bank_transfer', 'upi', 'card', 'netbanking'];
    if (!allowed.includes(method)) {
      return res.status(400).json({ error: 'Select a valid payment method.' });
    }

    const settings = await queryOne('SELECT * FROM payment_settings WHERE id = 1');
    let providerLabel = 'Online Payment';
    let maskedAccount = '';
    let utrNumber = '';
    let paymentRowStatus = 'success';
    let verificationStatus = 'verified';
    let orderStatus = 'confirmed';
    let orderPaymentStatus = 'paid';
    let historyTitle = 'Payment Verified';
    let historyNote = '';

    const txnRef = generateTransactionRef();
    const nowSql = sqlNow();

    if (method === 'direct_upi') {
      utrNumber = String(req.body.utrNumber || '').trim().toUpperCase();
      if (utrNumber.length < 6) {
        return res.status(400).json({
          error: 'Enter the UPI Transaction / UTR Reference number after sending payment.',
        });
      }
      providerLabel = 'Direct Bank UPI';
      maskedAccount = settings?.upi_id || 'Merchant UPI';
      paymentRowStatus = 'pending_verification';
      verificationStatus = 'pending_verification';
      orderStatus = 'pending_payment';
      orderPaymentStatus = 'pending';
      historyTitle = 'UPI Payment Submitted';
      historyNote = `Customer submitted direct UPI payment (UTR: ${utrNumber}). Awaiting admin bank verification.`;
    } else if (method === 'bank_transfer') {
      utrNumber = String(req.body.utrNumber || '').trim().toUpperCase();
      const senderName = String(req.body.senderName || order.delivery_name).trim();
      if (utrNumber.length < 6) {
        return res.status(400).json({
          error: 'Enter your NEFT / IMPS / RTGS UTR reference number after transferring.',
        });
      }
      providerLabel = `Bank Transfer (${settings?.bank_name || 'NEFT/IMPS'})`;
      maskedAccount = `From ${senderName}`;
      paymentRowStatus = 'pending_verification';
      verificationStatus = 'pending_verification';
      orderStatus = 'pending_payment';
      orderPaymentStatus = 'pending';
      historyTitle = 'Bank Transfer Submitted';
      historyNote = `Direct bank transfer submitted (UTR: ${utrNumber}). Admin will verify in bank statement.`;
    } else if (method === 'upi') {
      const upiId = String(req.body.upiId || '').trim();
      const app = String(req.body.upiApp || 'UPI App').trim();
      if (!upiId.includes('@')) {
        return res.status(400).json({ error: 'Please enter a valid UPI ID (e.g., name@okaxis).' });
      }
      providerLabel = `Demo UPI • ${app}`;
      maskedAccount = upiId;
      historyNote = `${providerLabel} demo payment (${txnRef}) verified instantly.`;
    } else if (method === 'card') {
      const digits = String(req.body.cardNumber || '').replace(/\D/g, '');
      const expiry = String(req.body.expiry || '').trim();
      const cvv = String(req.body.cvv || '').replace(/\D/g, '');
      if (digits.length < 12 || digits.length > 19) {
        return res.status(400).json({ error: 'Enter a valid demo card number (12–19 digits).' });
      }
      if (!/^\d{2}\/\d{2}$/.test(expiry)) {
        return res.status(400).json({ error: 'Enter expiry in MM/YY format.' });
      }
      if (cvv.length < 3 || cvv.length > 4) {
        return res.status(400).json({ error: 'Enter a valid 3 or 4 digit CVV.' });
      }
      const brand = digits.startsWith('4') ? 'Visa' : digits.startsWith('5') ? 'Mastercard' : 'RuPay';
      providerLabel = `Demo ${brand} Card`;
      maskedAccount = `•••• •••• •••• ${digits.slice(-4)}`;
      historyNote = `${providerLabel} demo payment (${txnRef}) verified instantly.`;
    } else if (method === 'netbanking') {
      const bank = String(req.body.bank || 'HDFC Bank').trim();
      providerLabel = `Demo Net Banking • ${bank}`;
      maskedAccount = `${bank.split(' ')[0].toUpperCase()} •••• ${Math.floor(1000 + Math.random() * 9000)}`;
      historyNote = `${providerLabel} demo payment (${txnRef}) verified instantly.`;
    }

    await execute(
      `
      INSERT INTO payments (
        order_id, transaction_ref, method, provider_label, amount,
        status, masked_account, utr_number, verification_status, paid_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `,
      [
        orderId,
        txnRef,
        method,
        providerLabel,
        order.total_amount,
        paymentRowStatus,
        maskedAccount,
        utrNumber,
        verificationStatus,
        nowSql,
      ]
    );

    await execute(
      `
      UPDATE orders
      SET payment_status = ?,
          payment_method = ?,
          status = ?,
          updated_at = ?
      WHERE id = ?
    `,
      [orderPaymentStatus, method, orderStatus, nowSql, orderId]
    );

    await execute(
      `
      INSERT INTO order_status_history (order_id, status, title, note, updated_by, created_at)
      VALUES (?, ?, ?, ?, ?, ?)
    `,
      [
        orderId,
        orderStatus,
        historyTitle,
        historyNote,
        verificationStatus === 'pending_verification' ? req.user.name : 'Payment Gateway (Demo)',
        nowSql,
      ]
    );

    const updated = await queryOne('SELECT * FROM orders WHERE id = ?', [orderId]);
    metric('payments.submitted', 1, { method, outcome: verificationStatus });
    res.json({
      order: await hydrateOrder(updated),
      transactionRef: txnRef,
      pendingVerification: verificationStatus === 'pending_verification',
    });
  })
);

// Get logged-in user's orders
router.get(
  '/my',
  requireAuth,
  asyncHandler(async (req, res) => {
    const rows = await queryAll(
      `
      SELECT * FROM orders
      WHERE user_id = ?
      ORDER BY id DESC
    `,
      [req.user.id]
    );
    const orders = await Promise.all(rows.map((r) => hydrateOrder(r)));
    res.json({ orders });
  })
);

// Track an order by order number (requires auth, owner or admin)
router.get(
  '/track/:orderNumber',
  requireAuth,
  asyncHandler(async (req, res) => {
    const orderNumber = String(req.params.orderNumber || '').trim().toUpperCase();
    const row = await queryOne('SELECT * FROM orders WHERE UPPER(order_number) = ?', [orderNumber]);

    if (!row) {
      return res.status(404).json({ error: `No order found matching ${orderNumber}.` });
    }
    if (row.user_id !== req.user.id && req.user.role !== 'admin') {
      return res.status(403).json({ error: 'This order belongs to another account.' });
    }
    res.json({ order: await hydrateOrder(row) });
  })
);

// Get order details by ID
router.get(
  '/:id',
  requireAuth,
  asyncHandler(async (req, res) => {
    const orderId = Number(req.params.id);
    const row = await queryOne('SELECT * FROM orders WHERE id = ?', [orderId]);
    if (!row) {
      return res.status(404).json({ error: 'Order not found.' });
    }
    if (row.user_id !== req.user.id && req.user.role !== 'admin') {
      return res.status(403).json({ error: 'Not authorized to view this order.' });
    }
    res.json({ order: await hydrateOrder(row) });
  })
);

module.exports = router;
