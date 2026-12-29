const crypto = require('node:crypto');
const { queryAll, queryOne } = require('../db');

const STATUS_META = {
  pending_payment: {
    label: 'Payment Pending',
    title: 'Order Placed',
    step: 0,
    description: 'Order received and awaiting online payment confirmation.',
  },
  confirmed: {
    label: 'Confirmed',
    title: 'Payment Verified',
    step: 1,
    description: 'Payment confirmed! Queued for fresh preparation.',
  },
  preparing: {
    label: 'Preparing',
    title: 'Freshly Preparing',
    step: 2,
    description: 'Blending your Siridhanya drink fresh in our kitchen.',
  },
  out_for_delivery: {
    label: 'Out for Delivery',
    title: 'Out for Delivery',
    step: 3,
    description: 'Chilled insulated box is on its way with our eco-rider.',
  },
  delivered: {
    label: 'Delivered',
    title: 'Delivered',
    step: 4,
    description: 'Enjoy your pure Siridhanya wellness drink!',
  },
  cancelled: {
    label: 'Cancelled',
    title: 'Order Cancelled',
    step: -1,
    description: 'This order was cancelled.',
  },
};

const VALID_STATUSES = Object.keys(STATUS_META);

const SIZE_MULTIPLIER = {
  '250 ml': 1,
  '300 ml': 1,
  '500 ml': 1.72,
  '1 L Glass Jar': 3.1,
};

function computeUnitPrice(basePrice, sizeLabel) {
  const mult = SIZE_MULTIPLIER[sizeLabel] || 1;
  return Math.round(basePrice * mult);
}

function generateOrderNumber(nextId) {
  const year = new Date().getFullYear();
  const seq = String(1000 + nextId).padStart(4, '0');
  const rand = crypto.randomBytes(1).toString('hex').toUpperCase();
  return `PK-${year}-${seq}${rand}`;
}

function generateTransactionRef() {
  const ts = Date.now().toString().slice(-7);
  const rand = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `TXNPK${ts}${rand}`;
}

function generateDeliveryOtp() {
  return String(crypto.randomInt(100000, 1000000));
}

function formatPaymentSettings(row) {
  if (!row) return null;
  return {
    businessName: row.business_name,
    upiId: row.upi_id || '',
    bankName: row.bank_name || '',
    accountHolder: row.account_holder || '',
    accountNumber: row.account_number || '',
    ifscCode: row.ifsc_code || '',
    branch: row.branch || '',
    enableDirectUpi: Boolean(row.enable_direct_upi),
    enableBankTransfer: Boolean(row.enable_bank_transfer),
    enableDemoGateway: Boolean(row.enable_demo_gateway),
    gatewayProvider: row.gateway_provider || 'razorpay',
    instructions: row.instructions || '',
    updatedAt: row.updated_at,
    hasBankDetails: Boolean(row.account_number && row.ifsc_code),
    hasUpiId: Boolean(row.upi_id && row.upi_id.includes('@')),
  };
}

function formatDrink(row) {
  if (!row) return null;
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    kannadaName: row.kannada_name,
    milletType: row.millet_type,
    category: row.category,
    price: row.price,
    volumeMl: row.volume_ml,
    shortDesc: row.short_desc,
    description: row.description,
    benefits: JSON.parse(row.benefits || '[]'),
    ingredients: row.ingredients,
    nutrition: JSON.parse(row.nutrition_json || '{}'),
    tags: JSON.parse(row.tags_json || '[]'),
    imageUrl: row.image_url,
    accentColor: row.accent_color,
    isFeatured: Boolean(row.is_featured),
    inStock: Boolean(row.in_stock),
    prepTimeMin: row.prep_time_min,
  };
}

async function hydrateOrder(orderRow) {
  if (!orderRow) return null;
  const [items, payment, history, customer] = await Promise.all([
    queryAll(
      `
      SELECT id, drink_id AS "drinkId", drink_name AS "drinkName", millet_type AS "milletType",
             size_label AS "sizeLabel", sweetness, unit_price AS "unitPrice",
             quantity, line_total AS "lineTotal", image_url AS "imageUrl"
      FROM order_items
      WHERE order_id = ?
      ORDER BY id ASC
    `,
      [orderRow.id]
    ),
    queryOne(
      `
      SELECT id, transaction_ref AS "transactionRef", method, provider_label AS "providerLabel",
             amount, status, masked_account AS "maskedAccount", utr_number AS "utrNumber",
             verification_status AS "verificationStatus", paid_at AS "paidAt"
      FROM payments
      WHERE order_id = ?
      ORDER BY id DESC
      LIMIT 1
    `,
      [orderRow.id]
    ),
    queryAll(
      `
      SELECT id, status, title, note, updated_by AS "updatedBy", created_at AS "createdAt"
      FROM order_status_history
      WHERE order_id = ?
      ORDER BY id ASC
    `,
      [orderRow.id]
    ),
    queryOne(
      `
      SELECT id, name, email, phone FROM users WHERE id = ?
    `,
      [orderRow.user_id]
    ),
  ]);

  return {
    id: orderRow.id,
    orderNumber: orderRow.order_number,
    userId: orderRow.user_id,
    customer: customer || null,
    status: orderRow.status,
    statusMeta: STATUS_META[orderRow.status] || STATUS_META.pending_payment,
    paymentStatus: orderRow.payment_status,
    paymentMethod: orderRow.payment_method,
    subtotal: orderRow.subtotal,
    deliveryFee: orderRow.delivery_fee,
    gstAmount: orderRow.gst_amount,
    totalAmount: orderRow.total_amount,
    delivery: {
      name: orderRow.delivery_name,
      phone: orderRow.delivery_phone,
      address: orderRow.delivery_address,
      city: orderRow.delivery_city,
      pincode: orderRow.delivery_pincode,
      slot: orderRow.delivery_slot,
    },
    orderNotes: orderRow.order_notes,
    estimatedDelivery: orderRow.estimated_delivery,
    // SECURITY: Never expose plaintext OTP in any API response (customer or admin)!
    hasDeliveryOtp: Boolean(orderRow.delivery_otp_hash),
    deliveryOtpGeneratedAt: orderRow.delivery_otp_generated_at || null,
    deliveryOtpExpiresAt: orderRow.delivery_otp_expires_at || null,
    deliveryOtpVerifiedAt: orderRow.delivery_otp_verified_at || null,
    deliveryOtpChannel: orderRow.delivery_otp_channel || '',
    deliveryOtpSentTo: orderRow.delivery_otp_sent_to || '',
    deliveryOtpStatus: orderRow.delivery_otp_status || '',
    deliveryOtpAttempts: Number(orderRow.delivery_otp_attempts) || 0,
    createdAt: orderRow.created_at,
    updatedAt: orderRow.updated_at,
    items,
    payment: payment || null,
    history,
  };
}

module.exports = {
  STATUS_META,
  VALID_STATUSES,
  SIZE_MULTIPLIER,
  computeUnitPrice,
  generateOrderNumber,
  generateTransactionRef,
  generateDeliveryOtp,
  formatPaymentSettings,
  formatDrink,
  hydrateOrder,
};
