const crypto = require('node:crypto');
const nodemailer = require('nodemailer');

const MAX_OTP_ATTEMPTS = 5;

function generateOtpCode() {
  return String(crypto.randomInt(100000, 1000000));
}

function hashOtp(otp) {
  const salt = crypto.randomBytes(12).toString('hex');
  const hash = crypto.scryptSync(String(otp), salt, 32).toString('hex');
  return `${salt}:${hash}`;
}

function verifyOtpHash(otp, storedHash) {
  if (!storedHash || !storedHash.includes(':') || !/^\d{6}$/.test(String(otp))) {
    return false;
  }
  const [salt, originalHex] = storedHash.split(':');
  const derived = crypto.scryptSync(String(otp), salt, 32);
  const original = Buffer.from(originalHex, 'hex');
  if (derived.length !== original.length) return false;
  return crypto.timingSafeEqual(derived, original);
}

function maskEmail(email) {
  if (!email || !email.includes('@')) return 'email';
  const [local, domain] = email.split('@');
  const visible = local.slice(0, 2);
  return `${visible}${'•'.repeat(Math.max(2, Math.min(5, local.length - 2)))}@${domain}`;
}

function maskPhone(phone) {
  const digits = String(phone || '').replace(/\D/g, '');
  if (digits.length < 4) return 'mobile';
  return `••••••${digits.slice(-4)}`;
}

function normalizeIndianPhone(phone) {
  const digits = String(phone || '').replace(/\D/g, '');
  if (digits.length === 10) return { ten: digits, intl: `91${digits}`, e164: `+91${digits}` };
  if (digits.length === 12 && digits.startsWith('91')) {
    return { ten: digits.slice(2), intl: digits, e164: `+${digits}` };
  }
  return { ten: digits.slice(-10), intl: digits, e164: `+${digits}` };
}

function formatOtpSettingsSafe(row) {
  if (!row) return null;
  return {
    defaultChannel: row.default_channel || 'auto',
    otpExpiryMinutes: row.otp_expiry_minutes || 30,
    enableEmail: Boolean(row.enable_email),
    smtpHost: row.smtp_host || 'smtp.gmail.com',
    smtpPort: Number(row.smtp_port) || 587,
    smtpUser: row.smtp_user || '',
    smtpFromName: row.smtp_from_name || 'Paka Kale Wellness Drinks',
    hasSmtpPass: Boolean(row.smtp_pass),
    isEmailConfigured: Boolean(row.enable_email && row.smtp_user && row.smtp_pass),
    enableWhatsapp: Boolean(row.enable_whatsapp),
    waPhoneNumberId: row.wa_phone_number_id || '',
    waTemplateName: row.wa_template_name || '',
    hasWaToken: Boolean(row.wa_access_token),
    isWhatsappConfigured: Boolean(
      row.enable_whatsapp && row.wa_phone_number_id && row.wa_access_token
    ),
    enableSms: Boolean(row.enable_sms),
    smsProvider: row.sms_provider || 'fast2sms',
    hasFast2smsKey: Boolean(row.fast2sms_api_key),
    twilioAccountSid: row.twilio_account_sid || '',
    hasTwilioAuthToken: Boolean(row.twilio_auth_token),
    twilioFromNumber: row.twilio_from_number || '',
    isSmsConfigured: Boolean(
      row.enable_sms &&
        ((row.sms_provider === 'fast2sms' && row.fast2sms_api_key) ||
          (row.sms_provider === 'twilio' &&
            row.twilio_account_sid &&
            row.twilio_auth_token &&
            row.twilio_from_number))
    ),
    updatedAt: row.updated_at,
  };
}

function createSmtpTransporter(settings, portOverride) {
  const port = Number(portOverride || settings.smtp_port) || 587;
  return nodemailer.createTransport({
    host: settings.smtp_host || 'smtp.gmail.com',
    port,
    secure: port === 465,
    requireTLS: port !== 465,
    auth: {
      user: settings.smtp_user,
      pass: settings.smtp_pass,
    },
  });
}

function isTlsCertChainError(err) {
  const code = err?.code || '';
  const msg = String(err?.message || '').toLowerCase();
  return (
    code === 'UNABLE_TO_VERIFY_LEAF_SIGNATURE' ||
    code === 'SELF_SIGNED_CERT_IN_CHAIN' ||
    msg.includes('unable to verify the first certificate') ||
    msg.includes('self-signed certificate in certificate chain')
  );
}

async function sendViaEmail(settings, { toEmail, customerName, orderNumber, otp, expiryMinutes }) {
  if (!toEmail) throw new Error('Customer email address is missing.');
  const configuredPort = Number(settings.smtp_port) || 587;

  const fromName = settings.smtp_from_name || 'Paka Kale Wellness Drinks';
  const html = `
    <div style="font-family: 'Segoe UI', Arial, sans-serif; max-width: 480px; margin: 0 auto; background: #F7F3EA; border-radius: 16px; overflow: hidden; border: 1px solid #DFD2B5;">
      <div style="background: #1B3B2B; color: #FBF8F1; padding: 24px; text-align: center;">
        <h2 style="margin: 0; font-size: 22px;">Paka Kale Siridhanya Drinks</h2>
        <p style="margin: 6px 0 0; font-size: 12px; color: #DF9B46; letter-spacing: 1px; text-transform: uppercase;">Delivery Verification Code</p>
      </div>
      <div style="padding: 28px; color: #12291E;">
        <p style="margin: 0 0 12px; font-size: 14px;">Hello <strong>${customerName}</strong>,</p>
        <p style="margin: 0 0 18px; font-size: 14px; line-height: 1.5;">
          Your fresh Siridhanya order <strong>${orderNumber}</strong> is on its way! Please share the 6-digit verification code below with our delivery partner <strong>only after receiving your drinks</strong>:
        </p>
        <div style="background: #FFFFFF; border: 2px dashed #C87D32; border-radius: 12px; padding: 18px; text-align: center; margin: 18px 0;">
          <span style="font-family: monospace; font-size: 32px; font-weight: bold; letter-spacing: 8px; color: #1B3B2B;">${otp}</span>
        </div>
        <p style="margin: 0; font-size: 12px; color: #2A5B42;">
          This code expires in ${expiryMinutes} minutes. Do not share it before receiving your order.
        </p>
      </div>
    </div>
  `;

  const mailOptions = {
    from: `"${fromName}" <${settings.smtp_user}>`,
    to: toEmail,
    subject: `Delivery OTP for Paka Kale Order ${orderNumber}`,
    text: `Hello ${customerName}, your Paka Kale delivery OTP for order ${orderNumber} is ${otp}. Valid for ${expiryMinutes} minutes. Share only after receiving your drinks.`,
    html,
  };

  try {
    await createSmtpTransporter(settings, configuredPort).sendMail(mailOptions);
  } catch (err) {
    // Some local mail shields (e.g., Avast) fail verification on implicit TLS 465
    // while signing STARTTLS on port 587 with the trusted system root CA.
    if (configuredPort === 465 && isTlsCertChainError(err)) {
      try {
        await createSmtpTransporter(settings, 587).sendMail(mailOptions);
        return { channel: 'email', maskedTo: maskEmail(toEmail) };
      } catch (retryErr) {
        err = retryErr;
      }
    }

    if (String(err?.message || '').includes('534-5.7.9')) {
      throw new Error(
        'Gmail rejected your normal password. Enable 2-Step Verification on Google Account, generate a 16-character App Password, and paste it in Google App Password.'
      );
    }
    if (String(err?.message || '').includes('535-5.7.8')) {
      throw new Error(
        'Gmail rejected the email or App Password (535-5.7.8). Make sure the Sender Email matches the Google Account and paste the exact 16-character Google App Password, then click Save OTP Settings.'
      );
    }
    throw err;
  }

  return { channel: 'email', maskedTo: maskEmail(toEmail) };
}

async function sendViaWhatsApp(settings, { toPhone, orderNumber, otp, expiryMinutes }) {
  const { intl } = normalizeIndianPhone(toPhone);
  if (intl.length < 10) throw new Error('Customer WhatsApp number is invalid.');

  const url = `https://graph.facebook.com/v20.0/${settings.wa_phone_number_id}/messages`;
  const body = settings.wa_template_name
    ? {
        messaging_product: 'whatsapp',
        to: intl,
        type: 'template',
        template: {
          name: settings.wa_template_name,
          language: { code: 'en' },
          components: [
            {
              type: 'body',
              parameters: [
                { type: 'text', text: String(orderNumber) },
                { type: 'text', text: String(otp) },
              ],
            },
          ],
        },
      }
    : {
        messaging_product: 'whatsapp',
        to: intl,
        type: 'text',
        text: {
          body: `Your Paka Kale order ${orderNumber} is out for delivery! Delivery Verification OTP: ${otp} (valid ${expiryMinutes} mins). Share ONLY after receiving your drinks.`,
        },
      };

  const res = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${settings.wa_access_token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`WhatsApp API error (${res.status}): ${errText.slice(0, 180)}`);
  }

  return { channel: 'whatsapp', maskedTo: maskPhone(toPhone) };
}

async function sendViaSms(settings, { toPhone, orderNumber, otp, expiryMinutes }) {
  const { ten, e164 } = normalizeIndianPhone(toPhone);
  const message = `Paka Kale Order ${orderNumber}: Your delivery OTP is ${otp}. Valid for ${expiryMinutes} mins. Share only after receiving your drinks.`;

  if (settings.sms_provider === 'twilio') {
    const url = `https://api.twilio.com/2010-04-01/Accounts/${settings.twilio_account_sid}/Messages.json`;
    const auth = Buffer.from(
      `${settings.twilio_account_sid}:${settings.twilio_auth_token}`
    ).toString('base64');
    const form = new URLSearchParams({
      From: settings.twilio_from_number,
      To: e164,
      Body: message,
    });
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        Authorization: `Basic ${auth}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: form.toString(),
    });
    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`Twilio SMS error (${res.status}): ${errText.slice(0, 180)}`);
    }
  } else {
    // Fast2SMS (India quick SMS route)
    const res = await fetch('https://www.fast2sms.com/dev/bulkV2', {
      method: 'POST',
      headers: {
        authorization: settings.fast2sms_api_key,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        route: 'q',
        message,
        numbers: ten,
      }),
    });
    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`Fast2SMS error (${res.status}): ${errText.slice(0, 180)}`);
    }
  }

  return { channel: 'sms', maskedTo: maskPhone(toPhone) };
}

/**
 * Generates a fresh 6-digit OTP, hashes it with scrypt, dispatches via real configured
 * Email / WhatsApp / SMS providers, and NEVER returns the plaintext OTP.
 */
async function dispatchDeliveryOtp({ order, otpSettings, preferredChannel = 'auto' }) {
  const otp = generateOtpCode();
  const otpHash = hashOtp(otp);
  const expiryMinutes = Math.max(5, Math.min(180, Number(otpSettings?.otp_expiry_minutes) || 30));
  const expiresAt = new Date(Date.now() + expiryMinutes * 60 * 1000).toISOString();

  const payload = {
    toEmail: order.customer?.email || '',
    toPhone: order.delivery?.phone || order.customer?.phone || '',
    customerName: order.delivery?.name || order.customer?.name || 'Customer',
    orderNumber: order.orderNumber,
    otp,
    expiryMinutes,
  };

  const canEmail = Boolean(otpSettings?.enable_email && otpSettings?.smtp_user && otpSettings?.smtp_pass);
  const canWa = Boolean(
    otpSettings?.enable_whatsapp && otpSettings?.wa_phone_number_id && otpSettings?.wa_access_token
  );
  const canSms = Boolean(
    otpSettings?.enable_sms &&
      ((otpSettings?.sms_provider === 'fast2sms' && otpSettings?.fast2sms_api_key) ||
        (otpSettings?.sms_provider === 'twilio' &&
          otpSettings?.twilio_account_sid &&
          otpSettings?.twilio_auth_token &&
          otpSettings?.twilio_from_number))
  );

  const chosen = preferredChannel === 'auto' ? otpSettings?.default_channel || 'auto' : preferredChannel;
  const targets = [];

  if (chosen === 'email' && canEmail) targets.push('email');
  else if (chosen === 'whatsapp' && canWa) targets.push('whatsapp');
  else if (chosen === 'sms' && canSms) targets.push('sms');
  else if (chosen === 'all') {
    if (canEmail) targets.push('email');
    if (canWa) targets.push('whatsapp');
    if (canSms) targets.push('sms');
  } else if (chosen === 'auto') {
    if (canWa) targets.push('whatsapp');
    if (canEmail) targets.push('email');
    if (canSms) targets.push('sms');
  }

  const sentChannels = [];
  const maskedTargets = [];
  const errors = [];

  for (const ch of targets) {
    try {
      let res;
      if (ch === 'email') res = await sendViaEmail(otpSettings, payload);
      else if (ch === 'whatsapp') res = await sendViaWhatsApp(otpSettings, payload);
      else if (ch === 'sms') res = await sendViaSms(otpSettings, payload);
      if (res) {
        sentChannels.push(res.channel);
        maskedTargets.push(`${res.channel.toUpperCase()}: ${res.maskedTo}`);
      }
    } catch (err) {
      errors.push(`${ch}: ${err.message}`);
    }
  }

  let status = 'sent';
  let channelSummary = sentChannels.join(', ');
  let maskedSummary = maskedTargets.join(' • ');

  if (sentChannels.length === 0) {
    // No live provider configured or all failed — NEVER leak OTP in HTTP response or browser UI!
    status = errors.length > 0 ? 'failed' : 'unconfigured';
    const fallbackLabel =
      chosen === 'whatsapp'
        ? `whatsapp (${maskPhone(payload.toPhone)})`
        : chosen === 'sms'
        ? `sms (${maskPhone(payload.toPhone)})`
        : `email (${maskEmail(payload.toEmail)})`;
    channelSummary = chosen === 'all' ? 'auto' : chosen;
    maskedSummary = fallbackLabel;

    // Only emit in server-side dev log when explicitly no live provider is configured (hidden from browser & admin!)
    if (process.env.NODE_ENV !== 'production') {
      console.log(
        `[DEV OTP Notice] Order ${order.orderNumber} -> ${fallbackLabel} | Configure Email/WhatsApp/SMS in Admin -> OTP Settings to send automatically. Code: ${otp}`
      );
    }
  }

  return {
    otpHash,
    expiresAt,
    expiryMinutes,
    status,
    channelSummary,
    maskedSummary,
    sentChannels,
    errors,
  };
}

module.exports = {
  MAX_OTP_ATTEMPTS,
  generateOtpCode,
  hashOtp,
  verifyOtpHash,
  maskEmail,
  maskPhone,
  formatOtpSettingsSafe,
  sendViaEmail,
  sendViaWhatsApp,
  sendViaSms,
  dispatchDeliveryOtp,
};
