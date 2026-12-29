const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { Pool } = require('pg');
const { attachDatabasePool } = require('@vercel/functions');

const CONNECTION_STRING =
  process.env.DATABASE_URL_POOLED || process.env.DATABASE_URL || process.env.POSTGRES_URL || '';
const isPostgres = Boolean(CONNECTION_STRING);

let pool = null;
let sqliteDb = null;

if (isPostgres) {
  const isLocalPg =
    CONNECTION_STRING.includes('localhost') ||
    CONNECTION_STRING.includes('127.0.0.1') ||
    CONNECTION_STRING.includes('sslmode=disable');
  pool = new Pool({
    connectionString: CONNECTION_STRING,
    ssl: isLocalPg ? false : { rejectUnauthorized: false },
  });
  attachDatabasePool(pool);
} else {
  if (process.env.VERCEL) {
    throw new Error(
      'Missing DATABASE_URL (or POSTGRES_URL) environment variable. Connect Neon Postgres or another Postgres database in Vercel Storage.'
    );
  }
  const { DatabaseSync } = require('node:sqlite');
  const dataDir = path.join(__dirname, '..', 'data');
  if (!fs.existsSync(dataDir)) {
    fs.mkdirSync(dataDir, { recursive: true });
  }
  const dbPath = path.join(dataDir, 'pakakale.db');
  sqliteDb = new DatabaseSync(dbPath);
  sqliteDb.exec('PRAGMA foreign_keys = ON;');
  sqliteDb.exec('PRAGMA journal_mode = WAL;');
}

function sqlNow() {
  return new Date().toISOString().replace('T', ' ').slice(0, 19);
}

function toPgSql(sql) {
  let idx = 0;
  let inSingleQuote = false;
  let out = '';
  for (let i = 0; i < sql.length; i += 1) {
    const ch = sql[i];
    if (ch === "'") {
      if (inSingleQuote && sql[i + 1] === "'") {
        out += "''";
        i += 1;
        continue;
      }
      inSingleQuote = !inSingleQuote;
      out += ch;
    } else if (ch === '?' && !inSingleQuote) {
      idx += 1;
      out += `$${idx}`;
    } else {
      out += ch;
    }
  }
  return out;
}

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

function verifyPassword(password, storedHash) {
  if (!storedHash || !storedHash.includes(':')) return false;
  const [salt, originalHex] = storedHash.split(':');
  const derived = crypto.scryptSync(password, salt, 64);
  const original = Buffer.from(originalHex, 'hex');
  if (derived.length !== original.length) return false;
  return crypto.timingSafeEqual(derived, original);
}

async function rawAll(client, sql, params = []) {
  if (isPostgres) {
    const res = await client.query(toPgSql(sql), params);
    return res.rows;
  }
  return sqliteDb.prepare(sql).all(...params);
}

async function rawGet(client, sql, params = []) {
  const rows = await rawAll(client, sql, params);
  return rows[0] || null;
}

async function rawRun(client, sql, params = []) {
  if (isPostgres) {
    const res = await client.query(toPgSql(sql), params);
    return { rowCount: res.rowCount || 0 };
  }
  const info = sqliteDb.prepare(sql).run(...params);
  return { rowCount: Number(info.changes || 0) };
}

async function rawInsertId(client, sql, params = []) {
  if (isPostgres) {
    const pgSql = /\bRETURNING\b/i.test(sql) ? toPgSql(sql) : `${toPgSql(sql)} RETURNING id`;
    const res = await client.query(pgSql, params);
    return Number(res.rows[0]?.id);
  }
  const info = sqliteDb.prepare(sql).run(...params);
  return Number(info.lastInsertRowid);
}

async function initPostgresSchema(client) {
  await client.query(`
    CREATE TABLE IF NOT EXISTS users (
      id SERIAL PRIMARY KEY,
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      phone TEXT DEFAULT '',
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'customer' CHECK(role IN ('customer', 'admin')),
      created_at TEXT NOT NULL DEFAULT to_char(NOW() AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI:SS')
    );

    CREATE TABLE IF NOT EXISTS sessions (
      token TEXT PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT to_char(NOW() AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI:SS')
    );

    CREATE TABLE IF NOT EXISTS drinks (
      id SERIAL PRIMARY KEY,
      slug TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      kannada_name TEXT DEFAULT '',
      millet_type TEXT NOT NULL,
      category TEXT NOT NULL,
      price INTEGER NOT NULL,
      volume_ml INTEGER NOT NULL DEFAULT 250,
      short_desc TEXT NOT NULL,
      description TEXT NOT NULL,
      benefits TEXT NOT NULL,
      ingredients TEXT NOT NULL,
      nutrition_json TEXT NOT NULL,
      tags_json TEXT NOT NULL,
      image_url TEXT NOT NULL,
      accent_color TEXT DEFAULT '#1B3B2B',
      is_featured INTEGER NOT NULL DEFAULT 0,
      in_stock INTEGER NOT NULL DEFAULT 1,
      prep_time_min INTEGER NOT NULL DEFAULT 12,
      created_at TEXT NOT NULL DEFAULT to_char(NOW() AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI:SS')
    );

    CREATE TABLE IF NOT EXISTS orders (
      id SERIAL PRIMARY KEY,
      order_number TEXT NOT NULL UNIQUE,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      status TEXT NOT NULL DEFAULT 'pending_payment'
        CHECK(status IN ('pending_payment', 'confirmed', 'preparing', 'out_for_delivery', 'delivered', 'cancelled')),
      payment_status TEXT NOT NULL DEFAULT 'pending'
        CHECK(payment_status IN ('pending', 'paid', 'failed', 'refunded')),
      payment_method TEXT DEFAULT NULL,
      subtotal INTEGER NOT NULL,
      delivery_fee INTEGER NOT NULL,
      gst_amount INTEGER NOT NULL,
      total_amount INTEGER NOT NULL,
      delivery_name TEXT NOT NULL,
      delivery_phone TEXT NOT NULL,
      delivery_address TEXT NOT NULL,
      delivery_city TEXT NOT NULL DEFAULT 'Bengaluru',
      delivery_pincode TEXT NOT NULL,
      delivery_slot TEXT NOT NULL DEFAULT 'Express (35–45 mins)',
      order_notes TEXT DEFAULT '',
      estimated_delivery TEXT,
      delivery_otp TEXT DEFAULT NULL,
      delivery_otp_hash TEXT DEFAULT NULL,
      delivery_otp_expires_at TEXT DEFAULT NULL,
      delivery_otp_attempts INTEGER NOT NULL DEFAULT 0,
      delivery_otp_channel TEXT DEFAULT '',
      delivery_otp_sent_to TEXT DEFAULT '',
      delivery_otp_status TEXT DEFAULT '',
      delivery_otp_generated_at TEXT DEFAULT NULL,
      delivery_otp_verified_at TEXT DEFAULT NULL,
      created_at TEXT NOT NULL DEFAULT to_char(NOW() AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI:SS'),
      updated_at TEXT NOT NULL DEFAULT to_char(NOW() AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI:SS')
    );

    CREATE TABLE IF NOT EXISTS otp_settings (
      id INTEGER PRIMARY KEY CHECK(id = 1),
      default_channel TEXT NOT NULL DEFAULT 'auto',
      otp_expiry_minutes INTEGER NOT NULL DEFAULT 30,
      enable_email INTEGER NOT NULL DEFAULT 0,
      smtp_host TEXT DEFAULT 'smtp.gmail.com',
      smtp_port INTEGER NOT NULL DEFAULT 587,
      smtp_user TEXT DEFAULT '',
      smtp_pass TEXT DEFAULT '',
      smtp_from_name TEXT DEFAULT 'Paka Kale Wellness Drinks',
      enable_whatsapp INTEGER NOT NULL DEFAULT 0,
      wa_phone_number_id TEXT DEFAULT '',
      wa_access_token TEXT DEFAULT '',
      wa_template_name TEXT DEFAULT '',
      enable_sms INTEGER NOT NULL DEFAULT 0,
      sms_provider TEXT DEFAULT 'fast2sms',
      fast2sms_api_key TEXT DEFAULT '',
      twilio_account_sid TEXT DEFAULT '',
      twilio_auth_token TEXT DEFAULT '',
      twilio_from_number TEXT DEFAULT '',
      updated_at TEXT NOT NULL DEFAULT to_char(NOW() AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI:SS')
    );

    CREATE TABLE IF NOT EXISTS payment_settings (
      id INTEGER PRIMARY KEY CHECK(id = 1),
      business_name TEXT NOT NULL DEFAULT 'Paka Kale Wellness Drinks',
      upi_id TEXT DEFAULT '',
      bank_name TEXT DEFAULT '',
      account_holder TEXT DEFAULT '',
      account_number TEXT DEFAULT '',
      ifsc_code TEXT DEFAULT '',
      branch TEXT DEFAULT '',
      enable_direct_upi INTEGER NOT NULL DEFAULT 1,
      enable_bank_transfer INTEGER NOT NULL DEFAULT 1,
      enable_demo_gateway INTEGER NOT NULL DEFAULT 1,
      gateway_provider TEXT DEFAULT 'razorpay',
      instructions TEXT DEFAULT 'Transfer the exact order amount and submit your 12-digit UTR / Reference number for instant verification.',
      updated_at TEXT NOT NULL DEFAULT to_char(NOW() AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI:SS')
    );

    CREATE TABLE IF NOT EXISTS order_items (
      id SERIAL PRIMARY KEY,
      order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
      drink_id INTEGER NOT NULL REFERENCES drinks(id),
      drink_name TEXT NOT NULL,
      millet_type TEXT NOT NULL,
      size_label TEXT NOT NULL DEFAULT '250 ml',
      sweetness TEXT NOT NULL DEFAULT 'Organic Jaggery',
      unit_price INTEGER NOT NULL,
      quantity INTEGER NOT NULL,
      line_total INTEGER NOT NULL,
      image_url TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS payments (
      id SERIAL PRIMARY KEY,
      order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
      transaction_ref TEXT NOT NULL UNIQUE,
      method TEXT NOT NULL CHECK(method IN ('upi', 'card', 'netbanking', 'bank_transfer', 'direct_upi')),
      provider_label TEXT NOT NULL,
      amount INTEGER NOT NULL,
      status TEXT NOT NULL DEFAULT 'success' CHECK(status IN ('success', 'pending_verification', 'failed', 'refunded')),
      masked_account TEXT DEFAULT '',
      utr_number TEXT DEFAULT '',
      verification_status TEXT DEFAULT 'verified',
      paid_at TEXT NOT NULL DEFAULT to_char(NOW() AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI:SS')
    );

    CREATE TABLE IF NOT EXISTS order_status_history (
      id SERIAL PRIMARY KEY,
      order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
      status TEXT NOT NULL,
      title TEXT NOT NULL,
      note TEXT DEFAULT '',
      updated_by TEXT DEFAULT 'System',
      created_at TEXT NOT NULL DEFAULT to_char(NOW() AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI:SS')
    );
  `);

  await client.query(`
    INSERT INTO payment_settings (id, business_name, upi_id, bank_name, account_holder, account_number, ifsc_code, branch)
    VALUES (1, 'Paka Kale Wellness Drinks', '', '', '', '', '', '')
    ON CONFLICT (id) DO NOTHING
  `);

  await client.query(`
    INSERT INTO otp_settings (id) VALUES (1)
    ON CONFLICT (id) DO NOTHING
  `);
}

function initSqliteSchema() {
  sqliteDb.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE COLLATE NOCASE,
      phone TEXT DEFAULT '',
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'customer' CHECK(role IN ('customer', 'admin')),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS sessions (
      token TEXT PRIMARY KEY,
      user_id INTEGER NOT NULL,
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS drinks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      slug TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      kannada_name TEXT DEFAULT '',
      millet_type TEXT NOT NULL,
      category TEXT NOT NULL,
      price INTEGER NOT NULL,
      volume_ml INTEGER NOT NULL DEFAULT 250,
      short_desc TEXT NOT NULL,
      description TEXT NOT NULL,
      benefits TEXT NOT NULL,
      ingredients TEXT NOT NULL,
      nutrition_json TEXT NOT NULL,
      tags_json TEXT NOT NULL,
      image_url TEXT NOT NULL,
      accent_color TEXT DEFAULT '#1B3B2B',
      is_featured INTEGER NOT NULL DEFAULT 0,
      in_stock INTEGER NOT NULL DEFAULT 1,
      prep_time_min INTEGER NOT NULL DEFAULT 12,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS orders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_number TEXT NOT NULL UNIQUE,
      user_id INTEGER NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending_payment'
        CHECK(status IN ('pending_payment', 'confirmed', 'preparing', 'out_for_delivery', 'delivered', 'cancelled')),
      payment_status TEXT NOT NULL DEFAULT 'pending'
        CHECK(payment_status IN ('pending', 'paid', 'failed', 'refunded')),
      payment_method TEXT DEFAULT NULL,
      subtotal INTEGER NOT NULL,
      delivery_fee INTEGER NOT NULL,
      gst_amount INTEGER NOT NULL,
      total_amount INTEGER NOT NULL,
      delivery_name TEXT NOT NULL,
      delivery_phone TEXT NOT NULL,
      delivery_address TEXT NOT NULL,
      delivery_city TEXT NOT NULL DEFAULT 'Bengaluru',
      delivery_pincode TEXT NOT NULL,
      delivery_slot TEXT NOT NULL DEFAULT 'Express (35–45 mins)',
      order_notes TEXT DEFAULT '',
      estimated_delivery TEXT,
      delivery_otp TEXT DEFAULT NULL,
      delivery_otp_hash TEXT DEFAULT NULL,
      delivery_otp_expires_at TEXT DEFAULT NULL,
      delivery_otp_attempts INTEGER NOT NULL DEFAULT 0,
      delivery_otp_channel TEXT DEFAULT '',
      delivery_otp_sent_to TEXT DEFAULT '',
      delivery_otp_status TEXT DEFAULT '',
      delivery_otp_generated_at TEXT DEFAULT NULL,
      delivery_otp_verified_at TEXT DEFAULT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS otp_settings (
      id INTEGER PRIMARY KEY CHECK(id = 1),
      default_channel TEXT NOT NULL DEFAULT 'auto',
      otp_expiry_minutes INTEGER NOT NULL DEFAULT 30,
      enable_email INTEGER NOT NULL DEFAULT 0,
      smtp_host TEXT DEFAULT 'smtp.gmail.com',
      smtp_port INTEGER NOT NULL DEFAULT 587,
      smtp_user TEXT DEFAULT '',
      smtp_pass TEXT DEFAULT '',
      smtp_from_name TEXT DEFAULT 'Paka Kale Wellness Drinks',
      enable_whatsapp INTEGER NOT NULL DEFAULT 0,
      wa_phone_number_id TEXT DEFAULT '',
      wa_access_token TEXT DEFAULT '',
      wa_template_name TEXT DEFAULT '',
      enable_sms INTEGER NOT NULL DEFAULT 0,
      sms_provider TEXT DEFAULT 'fast2sms',
      fast2sms_api_key TEXT DEFAULT '',
      twilio_account_sid TEXT DEFAULT '',
      twilio_auth_token TEXT DEFAULT '',
      twilio_from_number TEXT DEFAULT '',
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS payment_settings (
      id INTEGER PRIMARY KEY CHECK(id = 1),
      business_name TEXT NOT NULL DEFAULT 'Paka Kale Wellness Drinks',
      upi_id TEXT DEFAULT '',
      bank_name TEXT DEFAULT '',
      account_holder TEXT DEFAULT '',
      account_number TEXT DEFAULT '',
      ifsc_code TEXT DEFAULT '',
      branch TEXT DEFAULT '',
      enable_direct_upi INTEGER NOT NULL DEFAULT 1,
      enable_bank_transfer INTEGER NOT NULL DEFAULT 1,
      enable_demo_gateway INTEGER NOT NULL DEFAULT 1,
      gateway_provider TEXT DEFAULT 'razorpay',
      instructions TEXT DEFAULT 'Transfer the exact order amount and submit your 12-digit UTR / Reference number for instant verification.',
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS order_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id INTEGER NOT NULL,
      drink_id INTEGER NOT NULL,
      drink_name TEXT NOT NULL,
      millet_type TEXT NOT NULL,
      size_label TEXT NOT NULL DEFAULT '250 ml',
      sweetness TEXT NOT NULL DEFAULT 'Organic Jaggery',
      unit_price INTEGER NOT NULL,
      quantity INTEGER NOT NULL,
      line_total INTEGER NOT NULL,
      image_url TEXT NOT NULL,
      FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE,
      FOREIGN KEY (drink_id) REFERENCES drinks(id)
    );

    CREATE TABLE IF NOT EXISTS payments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id INTEGER NOT NULL,
      transaction_ref TEXT NOT NULL UNIQUE,
      method TEXT NOT NULL CHECK(method IN ('upi', 'card', 'netbanking', 'bank_transfer', 'direct_upi')),
      provider_label TEXT NOT NULL,
      amount INTEGER NOT NULL,
      status TEXT NOT NULL DEFAULT 'success' CHECK(status IN ('success', 'pending_verification', 'failed', 'refunded')),
      masked_account TEXT DEFAULT '',
      paid_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS order_status_history (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id INTEGER NOT NULL,
      status TEXT NOT NULL,
      title TEXT NOT NULL,
      note TEXT DEFAULT '',
      updated_by TEXT DEFAULT 'System',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE
    );
  `);

  // Safe migrations for existing SQLite databases created before OTP columns existed
  const orderCols = sqliteDb.prepare('PRAGMA table_info(orders)').all().map((c) => c.name);
  if (!orderCols.includes('delivery_otp')) {
    sqliteDb.exec('ALTER TABLE orders ADD COLUMN delivery_otp TEXT DEFAULT NULL;');
  }
  if (!orderCols.includes('delivery_otp_generated_at')) {
    sqliteDb.exec('ALTER TABLE orders ADD COLUMN delivery_otp_generated_at TEXT DEFAULT NULL;');
  }
  if (!orderCols.includes('delivery_otp_verified_at')) {
    sqliteDb.exec('ALTER TABLE orders ADD COLUMN delivery_otp_verified_at TEXT DEFAULT NULL;');
  }

  const paymentCols = sqliteDb.prepare('PRAGMA table_info(payments)').all().map((c) => c.name);
  if (!paymentCols.includes('utr_number')) {
    sqliteDb.exec("ALTER TABLE payments ADD COLUMN utr_number TEXT DEFAULT '';");
  }
  if (!paymentCols.includes('verification_status')) {
    sqliteDb.exec("ALTER TABLE payments ADD COLUMN verification_status TEXT DEFAULT 'verified';");
  }

  // Ensure singleton payment_settings row exists
  const settingsRow = sqliteDb.prepare('SELECT id FROM payment_settings WHERE id = 1').get();
  if (!settingsRow) {
    sqliteDb.prepare(`
      INSERT INTO payment_settings (id, business_name, upi_id, bank_name, account_holder, account_number, ifsc_code, branch)
      VALUES (1, 'Paka Kale Wellness Drinks', '', '', '', '', '', '')
    `).run();
  }

  // Upgrade legacy payments table CHECK constraints if created earlier
  const paySchema = sqliteDb.prepare("SELECT sql FROM sqlite_master WHERE type='table' AND name='payments'").get();
  if (paySchema?.sql && !paySchema.sql.includes('bank_transfer')) {
    sqliteDb.exec('PRAGMA foreign_keys = OFF;');
    sqliteDb.exec(`
      CREATE TABLE payments_new (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        order_id INTEGER NOT NULL,
        transaction_ref TEXT NOT NULL UNIQUE,
        method TEXT NOT NULL CHECK(method IN ('upi', 'card', 'netbanking', 'bank_transfer', 'direct_upi')),
        provider_label TEXT NOT NULL,
        amount INTEGER NOT NULL,
        status TEXT NOT NULL DEFAULT 'success' CHECK(status IN ('success', 'pending_verification', 'failed', 'refunded')),
        masked_account TEXT DEFAULT '',
        utr_number TEXT DEFAULT '',
        verification_status TEXT DEFAULT 'verified',
        paid_at TEXT NOT NULL DEFAULT (datetime('now')),
        FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE
      );
      INSERT INTO payments_new (id, order_id, transaction_ref, method, provider_label, amount, status, masked_account, utr_number, verification_status, paid_at)
      SELECT id, order_id, transaction_ref, method, provider_label, amount, status, masked_account, COALESCE(utr_number, ''), COALESCE(verification_status, 'verified'), paid_at FROM payments;
      DROP TABLE payments;
      ALTER TABLE payments_new RENAME TO payments;
    `);
    sqliteDb.exec('PRAGMA foreign_keys = ON;');
  }

  // Safe migrations for hashed OTP columns (never store plaintext OTP)
  const extraOtpCols = [
    ['delivery_otp_hash', 'TEXT DEFAULT NULL'],
    ['delivery_otp_expires_at', 'TEXT DEFAULT NULL'],
    ['delivery_otp_attempts', 'INTEGER NOT NULL DEFAULT 0'],
    ['delivery_otp_channel', "TEXT DEFAULT ''"],
    ['delivery_otp_sent_to', "TEXT DEFAULT ''"],
    ['delivery_otp_status', "TEXT DEFAULT ''"],
  ];
  const refreshedCols = sqliteDb.prepare('PRAGMA table_info(orders)').all().map((c) => c.name);
  for (const [col, def] of extraOtpCols) {
    if (!refreshedCols.includes(col)) {
      sqliteDb.exec(`ALTER TABLE orders ADD COLUMN ${col} ${def};`);
    }
  }

  // Ensure singleton otp_settings row exists
  const otpSettingsRow = sqliteDb.prepare('SELECT id FROM otp_settings WHERE id = 1').get();
  if (!otpSettingsRow) {
    sqliteDb.prepare(`INSERT INTO otp_settings (id) VALUES (1)`).run();
  }

  // Scrub any legacy plaintext delivery_otp values by hashing them immediately
  const legacyPlain = sqliteDb.prepare('SELECT id, delivery_otp FROM orders WHERE delivery_otp IS NOT NULL').all();
  for (const row of legacyPlain) {
    const salt = crypto.randomBytes(12).toString('hex');
    const hashed = crypto.scryptSync(String(row.delivery_otp), salt, 32).toString('hex');
    const exp = new Date(Date.now() + 60 * 60 * 1000).toISOString();
    sqliteDb.prepare(`
      UPDATE orders
      SET delivery_otp_hash = COALESCE(delivery_otp_hash, ?),
          delivery_otp_expires_at = COALESCE(delivery_otp_expires_at, ?),
          delivery_otp = NULL
      WHERE id = ?
    `).run(`${salt}:${hashed}`, exp, row.id);
  }

  // Ensure any existing out_for_delivery seeded order has a hashed OTP ready (never plaintext)
  const activeOut = sqliteDb.prepare("SELECT id FROM orders WHERE status = 'out_for_delivery' AND delivery_otp_hash IS NULL").all();
  for (const row of activeOut) {
    const otp = String(crypto.randomInt(100000, 1000000));
    const salt = crypto.randomBytes(12).toString('hex');
    const hashed = crypto.scryptSync(otp, salt, 32).toString('hex');
    const exp = new Date(Date.now() + 60 * 60 * 1000).toISOString();
    sqliteDb.prepare(`
      UPDATE orders
      SET delivery_otp_hash = ?,
          delivery_otp_expires_at = ?,
          delivery_otp_channel = 'email',
          delivery_otp_status = 'console_fallback',
          delivery_otp_generated_at = ?
      WHERE id = ?
    `).run(`${salt}:${hashed}`, exp, sqlNow(), row.id);
  }
}

async function seedData(client) {
  const userCountRow = await rawGet(client, 'SELECT COUNT(*) as c FROM users');
  if (Number(userCountRow?.c || 0) === 0) {
    const userSql = `
      INSERT INTO users (name, email, phone, password_hash, role)
      VALUES (?, ?, ?, ?, ?)
    `;
    await rawRun(client, userSql, ['Paka Kale Admin', 'admin@pakakale.com', '+91 98450 11001', hashPassword('Admin@123'), 'admin']);
    await rawRun(client, userSql, ['Priya Sharma', 'priya@example.com', '+91 98801 44210', hashPassword('Customer@123'), 'customer']);
    await rawRun(client, userSql, ['Arjun Kulkarni', 'arjun@example.com', '+91 97402 88315', hashPassword('Customer@123'), 'customer']);
  }

  const drinkCountRow = await rawGet(client, 'SELECT COUNT(*) as c FROM drinks');
  if (Number(drinkCountRow?.c || 0) === 0) {
    const drinkSql = `
      INSERT INTO drinks (
        slug, name, kannada_name, millet_type, category, price, volume_ml,
        short_desc, description, benefits, ingredients, nutrition_json,
        tags_json, image_url, accent_color, is_featured, in_stock, prep_time_min
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `;

    const drinks = [
      [
        'foxtail-millet-ambali',
        'Foxtail Millet Ambali',
        'Navane Ambali',
        'Foxtail (Navane)',
        'Probiotic Fermented',
        89,
        250,
        'Overnight fermented foxtail millet swirled with cultured buttermilk, ginger & curry leaves.',
        'Our signature Siridhanya probiotic drink prepared by slow-fermenting hand-pounded foxtail millet for 8 hours in earthenware pots. Finished with A2 curd buttermilk, crushed ginger, roasted cumin, and fragrant curry leaves for cooling gut nourishment.',
        JSON.stringify([
          'Rich in live gut-friendly probiotics',
          'Supports steady blood sugar balance',
          'Naturally cooling & easily digestible',
          'High in Vitamin B12 and plant calcium'
        ]),
        'Fermented Foxtail Millet (Navane), Cultured A2 Buttermilk, Fresh Curry Leaves, Ginger, Roasted Cumin, Pink Himalayan Salt',
        JSON.stringify({ calories: 118, protein: '4.8g', fiber: '3.6g', carbs: '18g', sugar: '1.2g', gi: 'Low (50)' }),
        JSON.stringify(['Probiotic', 'Gut Health', 'Zero Added Sugar', 'Signature']),
        '/images/drink-ambali.jpg',
        '#1B3B2B',
        1,
        1,
        10
      ],
      [
        'kodo-millet-turmeric-elixir',
        'Kodo Turmeric Elixir',
        'Arka Haridra',
        'Kodo (Arka)',
        'Immunity Elixirs',
        109,
        250,
        'Silky golden kodo millet infused with raw Lakadong turmeric, cracked pepper & saffron.',
        'A restorative immunity elixir blending gently roasted kodo millet with freshly pressed Lakadong turmeric root, Malabar black pepper for absorption, cardamom, and silky almond-coconut milk.',
        JSON.stringify([
          'High antioxidant curcumin absorption',
          'Helps detoxify & purify the liver',
          'Rich in dietary fiber and polyphenols',
          'Soothing anti-inflammatory blend'
        ]),
        'Kodo Millet (Arka), Fresh Raw Turmeric, Almond Milk, Black Pepper, Saffron Strands, Organic Jaggery, Green Cardamom',
        JSON.stringify({ calories: 142, protein: '5.1g', fiber: '4.2g', carbs: '20g', sugar: '5.5g', gi: 'Low (48)' }),
        JSON.stringify(['Immunity', 'Anti-Inflammatory', 'Dairy-Free']),
        '/images/drink-turmeric.jpg',
        '#C87D32',
        1,
        1,
        12
      ],
      [
        'little-millet-rose-cooler',
        'Little Millet Rose Cooler',
        'Saame Gulabi',
        'Little (Saame)',
        'Cooling Classics',
        99,
        250,
        'Chilled velvety little millet steeped with sun-kissed damask rose petals & cardamom.',
        'Delicate, floral, and deeply rejuvenating. Whole little millet is soaked, slow-cooked, and blended smooth with artisanal gulkand rose preserve, crushed green cardamom, and soaked sabja seeds.',
        JSON.stringify([
          'Naturally rich in iron & magnesium',
          'Balances hormones & reproductive wellness',
          'Instant natural heat-relief cooler',
          'Supports restful sleep & calm mood'
        ]),
        'Little Millet (Saame), Organic Damask Rose Petals, Gulkand, Green Cardamom, Sabja Seeds, Raw Milk / Oat Milk',
        JSON.stringify({ calories: 136, protein: '4.2g', fiber: '3.4g', carbs: '22g', sugar: '6.8g', gi: 'Low (52)' }),
        JSON.stringify(['Cooling', 'Iron-Rich', 'Bestseller']),
        '/images/drink-rose.jpg',
        '#B85C68',
        1,
        1,
        10
      ],
      [
        'barnyard-millet-mint-chaas',
        'Barnyard Mint Chaas',
        'Oodalu Pudina',
        'Barnyard (Oodalu)',
        'Probiotic Fermented',
        79,
        250,
        'Crisp probiotic barnyard millet chaas muddled with garden mint, lime & coriander.',
        'Our lightest everyday refresher. Fermented barnyard millet blended with spiced curd, fresh garden mint leaves, tender cilantro, cucumber notes, and a hint of black salt.',
        JSON.stringify([
          'Ultra-low calorie & weight-friendly',
          'Supports healthy liver & kidney function',
          'Natural electrolyte replenishment',
          'High soluble fiber keeps you full'
        ]),
        'Fermented Barnyard Millet (Oodalu), Buttermilk, Fresh Mint Leaves, Coriander, Lime Juice, Roasted Jeera, Black Salt',
        JSON.stringify({ calories: 88, protein: '3.9g', fiber: '3.9g', carbs: '12g', sugar: '0.9g', gi: 'Very Low (44)' }),
        JSON.stringify(['Low Cal', 'Detox', 'Probiotic']),
        '/images/drink-mint.jpg',
        '#2A5B42',
        1,
        1,
        8
      ],
      [
        'sprouted-ragi-cocoa-malt',
        'Sprouted Ragi Cocoa Malt',
        'Mola Ragi Cocoa',
        'Ragi (Finger Millet)',
        'Energy Malts',
        105,
        250,
        'Stone-ground sprouted finger millet whisked with raw cacao, Medjool dates & vanilla.',
        'Wholesome childhood nostalgia reimagined for modern wellness. We sprout organic ragi for 36 hours to triple mineral bioavailability, roast it slowly, and blend it with unsweetened raw cacao and creamy date nectar.',
        JSON.stringify([
          'Powerhouse of natural calcium for bones',
          'Sustained clean energy without caffeine crash',
          'Kid-approved natural chocolate taste',
          'High bioavailable iron from sprouting'
        ]),
        'Sprouted Ragi (Finger Millet), Single-Origin Raw Cacao, Medjool Dates, Pinch of Sea Salt, Warm A2 / Almond Milk',
        JSON.stringify({ calories: 168, protein: '6.2g', fiber: '4.5g', carbs: '24g', sugar: '7.2g', gi: 'Low (54)' }),
        JSON.stringify(['High Calcium', 'Energy', 'Kid Favorite']),
        '/images/drink-cocoa-ragi.jpg',
        '#5C3D2E',
        1,
        1,
        12
      ],
      [
        'browntop-fiber-tonic',
        'Browntop Fiber Tonic',
        'Korale Detox',
        'Browntop (Korale)',
        'Immunity Elixirs',
        119,
        250,
        'Nutrient-dense sprouted browntop millet with tender coconut water, chia & flaxseed.',
        'Known as the queen of Siridhanya millets, browntop packs an unmatched 12% dietary fiber. Whisked gently with fresh tender coconut water, cold-pressed lemon, and soaked chia seeds for deep digestive cleansing.',
        JSON.stringify([
          'Highest fiber positive millet (12g/100g)',
          'Promotes clean gut microbiome diversity',
          'Hydrating potassium-rich coconut base',
          'Supports healthy cholesterol levels'
        ]),
        'Sprouted Browntop Millet (Korale), Fresh Tender Coconut Water, Lemon Juice, Flaxseed Meal, Chia Seeds, Raw Honey / Jaggery',
        JSON.stringify({ calories: 124, protein: '4.4g', fiber: '6.8g', carbs: '17g', sugar: '4.1g', gi: 'Very Low (46)' }),
        JSON.stringify(['High Fiber', 'Detox', 'Dairy-Free']),
        '/images/drink-browntop.jpg',
        '#4A6B4E',
        0,
        1,
        14
      ],
      [
        'panchamrit-siridhanya-smoothie',
        'Panchamrit 5-Millet Smoothie',
        'Panchasiridhanya',
        'All 5 Positive Millets',
        'Energy Malts',
        149,
        300,
        'All five Siridhanya millets blended with banana, soaked almonds, figs & saffron.',
        'A complete meal-in-a-bottle featuring equal harmonious portions of Foxtail, Little, Kodo, Barnyard, and Browntop millets — slow-steamed and blended silky with ripe Robusta banana, Anjeer figs, and soaked Badam.',
        JSON.stringify([
          'Balanced spectrum of all 5 Siridhanya grains',
          '8g plant protein for post-workout recovery',
          'Sustained satiety for up to 4 hours',
          'No refined sugar or artificial thickeners'
        ]),
        'Foxtail, Little, Kodo, Barnyard & Browntop Millets, Ripe Banana, Soaked Almonds, Dried Figs, Saffron, Organic Cardamom',
        JSON.stringify({ calories: 228, protein: '8.1g', fiber: '5.9g', carbs: '31g', sugar: '9.5g', gi: 'Low (53)' }),
        JSON.stringify(['Meal Replacement', 'Protein Rich', 'All 5 Millets']),
        '/images/drink-panchamrit.jpg',
        '#8A5E2B',
        1,
        1,
        15
      ],
      [
        'foxtail-mango-lassi',
        'Foxtail Mango Lassi',
        'Navane Mavu Lassi',
        'Foxtail (Navane)',
        'Cooling Classics',
        129,
        250,
        'Creamy fermented foxtail millet curd whipped with real Ratnagiri Alphonso mango pulp.',
        'Golden summer comfort made gut-friendly. Thick probiotic foxtail millet curd folded with ripe Alphonso mango puree, toasted pistachio slivers, and a whisper of saffron.',
        JSON.stringify([
          'Rich in Vitamin A, C & live cultures',
          'Gentler glycemic response than regular lassi',
          'No syrups — 100% real mango pulp',
          'Refreshing afternoon energy boost'
        ]),
        'Fermented Foxtail Millet Curd, Ratnagiri Alphonso Mango Pulp, Organic Jaggery, Cardamom, Pistachio Slivers',
        JSON.stringify({ calories: 174, protein: '5.0g', fiber: '3.2g', carbs: '27g', sugar: '11.4g', gi: 'Low-Med (55)' }),
        JSON.stringify(['Seasonal', 'Probiotic', 'Crowd Pleaser']),
        '/images/drink-mango.jpg',
        '#D4881F',
        0,
        1,
        10
      ],
      [
        'little-millet-jaggery-kheer',
        'Little Millet Jaggery Shake',
        'Saame Bella Payasa',
        'Little (Saame)',
        'Energy Malts',
        115,
        250,
        'Comforting traditional millet payasa chilled with palm jaggery & toasted cashews.',
        'Inspired by heirloom Karnataka temple payasa, made light and drinkable for daily enjoyment. Slow-simmered little millet sweetened with unrefined palm jaggery (karupatti) and nutty toasted cashew milk.',
        JSON.stringify([
          'Unrefined palm jaggery loaded with minerals',
          'Warm or chilled comfort any time of day',
          'High in healthy plant fats from cashews',
          'Supports postpartum & elder nutrition'
        ]),
        'Little Millet (Saame), Unrefined Palm Jaggery, Roasted Cashew Milk, Nutmeg, Cardamom, Golden Raisins',
        JSON.stringify({ calories: 182, protein: '4.6g', fiber: '3.1g', carbs: '28g', sugar: '10.2g', gi: 'Low (53)' }),
        JSON.stringify(['Traditional', 'Dairy-Free', 'Warm / Chilled']),
        '/images/drink-turmeric.jpg',
        '#9A6324',
        0,
        1,
        12
      ],
      [
        'kodo-spiced-kokum-cooler',
        'Kodo Spiced Kokum Cooler',
        'Arka Punarpuli',
        'Kodo (Arka)',
        'Cooling Classics',
        95,
        250,
        'Tangy coastal kokum berry infused with kodo millet decoction, jeera & black salt.',
        'A zippy sweet-tangy Karavali classic paired with mineral-rich kodo millet decoction. Naturally ruby-red, ultra-hydrating, and ideal after sunny commutes or heavy meals.',
        JSON.stringify([
          'Traditional digestive & acidity reliever',
          'Rich in garcinol antioxidants & Vitamin C',
          'Zero caffeine & naturally vegan',
          'Instant cooling electrolyte drink'
        ]),
        'Kodo Millet Decoction, Sun-Dried Kokum Petals, Organic Jaggery, Roasted Cumin, Black Salt, Mint',
        JSON.stringify({ calories: 94, protein: '2.4g', fiber: '2.8g', carbs: '19g', sugar: '5.9g', gi: 'Low (47)' }),
        JSON.stringify(['Vegan', 'Digestive', 'Tangy']),
        '/images/drink-rose.jpg',
        '#8E2B48',
        0,
        1,
        8
      ]
    ];

    for (const d of drinks) {
      await rawRun(client, drinkSql, d);
    }
  }

  const orderCountRow = await rawGet(client, 'SELECT COUNT(*) as c FROM orders');
  if (Number(orderCountRow?.c || 0) === 0) {
    const priya = await rawGet(client, 'SELECT id FROM users WHERE email = ?', ['priya@example.com']);
    const arjun = await rawGet(client, 'SELECT id FROM users WHERE email = ?', ['arjun@example.com']);
    const allDrinks = await rawAll(client, 'SELECT id, name, millet_type, price, image_url FROM drinks');
    const byName = Object.fromEntries(allDrinks.map((d) => [d.name, d]));

    const createSample = async ({
      orderNumber, userId, status, paymentStatus, paymentMethod, providerLabel,
      maskedAccount, address, pincode, slot, items, minutesAgo, notes, history
    }) => {
      let subtotal = 0;
      const computedItems = items.map((it) => {
        const drink = byName[it.name] || allDrinks[0];
        const lineTotal = it.unitPrice * it.qty;
        subtotal += lineTotal;
        return { drink, ...it, lineTotal };
      });
      const deliveryFee = subtotal >= 299 ? 0 : 35;
      const gstAmount = Math.round(subtotal * 0.05);
      const totalAmount = subtotal + deliveryFee + gstAmount;
      const createdAt = new Date(Date.now() - minutesAgo * 60 * 1000).toISOString().replace('T', ' ').slice(0, 19);
      const estDelivery = new Date(Date.now() + (status === 'delivered' ? -15 : 28) * 60 * 1000).toISOString();

      const orderId = await rawInsertId(
        client,
        `
        INSERT INTO orders (
          order_number, user_id, status, payment_status, payment_method,
          subtotal, delivery_fee, gst_amount, total_amount,
          delivery_name, delivery_phone, delivery_address, delivery_city, delivery_pincode,
          delivery_slot, order_notes, estimated_delivery, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `,
        [
          orderNumber, userId, status, paymentStatus, paymentMethod || null,
          subtotal, deliveryFee, gstAmount, totalAmount,
          userId === priya.id ? 'Priya Sharma' : 'Arjun Kulkarni',
          userId === priya.id ? '+91 98801 44210' : '+91 97402 88315',
          address, 'Bengaluru', pincode, slot, notes || '', estDelivery, createdAt, createdAt,
        ]
      );

      const insItemSql = `
        INSERT INTO order_items (
          order_id, drink_id, drink_name, millet_type, size_label, sweetness,
          unit_price, quantity, line_total, image_url
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `;
      for (const ci of computedItems) {
        await rawRun(client, insItemSql, [
          orderId, ci.drink.id, ci.drink.name, ci.drink.millet_type,
          ci.size || '250 ml', ci.sweetness || 'Organic Jaggery',
          ci.unitPrice, ci.qty, ci.lineTotal, ci.drink.image_url,
        ]);
      }

      if (paymentStatus === 'paid') {
        const ref = `TXN${orderNumber.replace(/[^0-9]/g, '')}PK${orderId}`;
        await rawRun(
          client,
          `
          INSERT INTO payments (order_id, transaction_ref, method, provider_label, amount, status, masked_account, paid_at)
          VALUES (?, ?, ?, ?, ?, 'success', ?, ?)
        `,
          [orderId, ref, paymentMethod, providerLabel, totalAmount, maskedAccount, createdAt]
        );
      }

      const insHistSql = `
        INSERT INTO order_status_history (order_id, status, title, note, updated_by, created_at)
        VALUES (?, ?, ?, ?, ?, ?)
      `;
      for (const h of history) {
        const ts = new Date(Date.now() - h.minsAgo * 60 * 1000).toISOString().replace('T', ' ').slice(0, 19);
        await rawRun(client, insHistSql, [orderId, h.status, h.title, h.note, h.by, ts]);
      }
    };

    await createSample({
      orderNumber: 'PK-2026-1001',
      userId: priya.id,
      status: 'delivered',
      paymentStatus: 'paid',
      paymentMethod: 'upi',
      providerLabel: 'UPI • Google Pay',
      maskedAccount: 'priya@okicici',
      address: '42, 3rd Cross, Indiranagar 2nd Stage',
      pincode: '560038',
      slot: 'Morning (7–9 AM)',
      notes: 'Leave at reception if I am on a call.',
      minutesAgo: 185,
      items: [
        { name: 'Foxtail Millet Ambali', unitPrice: 89, qty: 2, sweetness: 'No Added Sugar' },
        { name: 'Kodo Turmeric Elixir', unitPrice: 109, qty: 1, sweetness: 'Organic Jaggery' }
      ],
      history: [
        { status: 'pending_payment', title: 'Order Placed', note: 'Fresh order received at Paka Kale kitchen.', by: 'System', minsAgo: 185 },
        { status: 'confirmed', title: 'Payment Verified', note: 'Online UPI payment confirmed.', by: 'Payment Gateway', minsAgo: 184 },
        { status: 'preparing', title: 'Freshly Preparing', note: 'Blending fermented foxtail ambali & turmeric elixir.', by: 'Paka Kale Kitchen', minsAgo: 170 },
        { status: 'out_for_delivery', title: 'Out for Delivery', note: 'Picked up by eco-rider Karthik in insulated bag.', by: 'Paka Kale Admin', minsAgo: 145 },
        { status: 'delivered', title: 'Delivered', note: 'Handed over chilled at Indiranagar doorstep.', by: 'Paka Kale Admin', minsAgo: 120 }
      ]
    });

    await createSample({
      orderNumber: 'PK-2026-1002',
      userId: priya.id,
      status: 'out_for_delivery',
      paymentStatus: 'paid',
      paymentMethod: 'card',
      providerLabel: 'Visa Debit Card',
      maskedAccount: '•••• •••• •••• 4821',
      address: '42, 3rd Cross, Indiranagar 2nd Stage',
      pincode: '560038',
      slot: 'Express (35–45 mins)',
      notes: 'Please include chilled glass straws.',
      minutesAgo: 28,
      items: [
        { name: 'Panchamrit 5-Millet Smoothie', unitPrice: 149, qty: 1, size: '300 ml', sweetness: 'Dates Sweetened' },
        { name: 'Little Millet Rose Cooler', unitPrice: 169, qty: 1, size: '500 ml', sweetness: 'Organic Jaggery' }
      ],
      history: [
        { status: 'pending_payment', title: 'Order Placed', note: 'Order created and awaiting payment.', by: 'System', minsAgo: 28 },
        { status: 'confirmed', title: 'Payment Verified', note: 'Card payment verified instantly.', by: 'Payment Gateway', minsAgo: 27 },
        { status: 'preparing', title: 'Freshly Preparing', note: 'Blending fresh Panchamrit smoothie & rose cooler.', by: 'Paka Kale Kitchen', minsAgo: 20 },
        { status: 'out_for_delivery', title: 'Out for Delivery', note: 'Rider Ramesh is 1.4 km away with your chilled box.', by: 'Paka Kale Admin', minsAgo: 8 }
      ]
    });

    await createSample({
      orderNumber: 'PK-2026-1003',
      userId: arjun.id,
      status: 'preparing',
      paymentStatus: 'paid',
      paymentMethod: 'upi',
      providerLabel: 'UPI • PhonePe',
      maskedAccount: 'arjun.k@ybl',
      address: '118, 12th Main, Koramangala 4th Block',
      pincode: '560034',
      slot: 'Express (35–45 mins)',
      notes: 'Less salt in Barnyard chaas.',
      minutesAgo: 18,
      items: [
        { name: 'Barnyard Mint Chaas', unitPrice: 79, qty: 2, sweetness: 'No Added Sugar' },
        { name: 'Sprouted Ragi Cocoa Malt', unitPrice: 105, qty: 2, sweetness: 'Dates Sweetened' }
      ],
      history: [
        { status: 'pending_payment', title: 'Order Placed', note: 'Order received.', by: 'System', minsAgo: 18 },
        { status: 'confirmed', title: 'Payment Verified', note: 'UPI payment via PhonePe confirmed.', by: 'Payment Gateway', minsAgo: 17 },
        { status: 'preparing', title: 'Freshly Preparing', note: 'Chef is muddling mint chaas & whisking sprouted ragi.', by: 'Paka Kale Kitchen', minsAgo: 11 }
      ]
    });

    await createSample({
      orderNumber: 'PK-2026-1004',
      userId: arjun.id,
      status: 'confirmed',
      paymentStatus: 'paid',
      paymentMethod: 'netbanking',
      providerLabel: 'Net Banking • HDFC Bank',
      maskedAccount: 'HDFC •••• 9012',
      address: '118, 12th Main, Koramangala 4th Block',
      pincode: '560034',
      slot: 'Evening (5–7 PM)',
      notes: '',
      minutesAgo: 6,
      items: [
        { name: 'Browntop Fiber Tonic', unitPrice: 119, qty: 2, sweetness: 'No Added Sugar' },
        { name: 'Foxtail Mango Lassi', unitPrice: 129, qty: 1, sweetness: 'Organic Jaggery' }
      ],
      history: [
        { status: 'pending_payment', title: 'Order Placed', note: 'Order created for Evening slot.', by: 'System', minsAgo: 6 },
        { status: 'confirmed', title: 'Payment Verified', note: 'Net Banking transaction verified.', by: 'Payment Gateway', minsAgo: 5 }
      ]
    });

    await createSample({
      orderNumber: 'PK-2026-1005',
      userId: priya.id,
      status: 'pending_payment',
      paymentStatus: 'pending',
      paymentMethod: null,
      address: '42, 3rd Cross, Indiranagar 2nd Stage',
      pincode: '560038',
      slot: 'Evening (5–7 PM)',
      notes: '',
      minutesAgo: 4,
      items: [
        { name: 'Kodo Spiced Kokum Cooler', unitPrice: 95, qty: 2, sweetness: 'Organic Jaggery' }
      ],
      history: [
        { status: 'pending_payment', title: 'Order Placed', note: 'Awaiting online payment confirmation.', by: 'System', minsAgo: 4 }
      ]
    });
  }

  if (isPostgres) {
    // Ensure out_for_delivery seeded order has a hashed OTP ready (never plaintext)
    const activeOut = await rawAll(
      client,
      "SELECT id FROM orders WHERE status = 'out_for_delivery' AND delivery_otp_hash IS NULL"
    );
    for (const row of activeOut) {
      const otp = String(crypto.randomInt(100000, 1000000));
      const salt = crypto.randomBytes(12).toString('hex');
      const hashed = crypto.scryptSync(otp, salt, 32).toString('hex');
      const exp = new Date(Date.now() + 60 * 60 * 1000).toISOString();
      await rawRun(
        client,
        `
        UPDATE orders
        SET delivery_otp_hash = ?,
            delivery_otp_expires_at = ?,
            delivery_otp_channel = 'email',
            delivery_otp_status = 'console_fallback',
            delivery_otp_generated_at = ?
        WHERE id = ?
      `,
        [`${salt}:${hashed}`, exp, sqlNow(), row.id]
      );
    }
  }
}

let readyPromise = null;

async function ensureDbReady() {
  if (!readyPromise) {
    readyPromise = (async () => {
      if (isPostgres) {
        const client = await pool.connect();
        try {
          await client.query('SELECT pg_advisory_lock(847291)');
          try {
            await initPostgresSchema(client);
            await seedData(client);
          } finally {
            await client.query('SELECT pg_advisory_unlock(847291)');
          }
        } finally {
          client.release();
        }
      } else {
        initSqliteSchema();
        await seedData(null);
      }
    })().catch((err) => {
      readyPromise = null;
      throw err;
    });
  }
  return readyPromise;
}

async function queryAll(sql, params = []) {
  await ensureDbReady();
  return rawAll(pool, sql, params);
}

async function queryOne(sql, params = []) {
  await ensureDbReady();
  return rawGet(pool, sql, params);
}

async function execute(sql, params = []) {
  await ensureDbReady();
  return rawRun(pool, sql, params);
}

async function insertAndGetId(sql, params = []) {
  await ensureDbReady();
  return rawInsertId(pool, sql, params);
}

module.exports = {
  isPostgres,
  sqlNow,
  ensureDbReady,
  queryAll,
  queryOne,
  execute,
  insertAndGetId,
  hashPassword,
  verifyPassword,
};
