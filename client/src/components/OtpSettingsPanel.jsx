import React, { useEffect, useState } from 'react';
import {
  Mail,
  MessageCircle,
  Smartphone,
  Save,
  Send,
  ShieldCheck,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';
import { api } from '../lib/api';
import { useToast } from '../context/ToastContext';

export default function OtpSettingsPanel() {
  const [form, setForm] = useState({
    defaultChannel: 'auto',
    otpExpiryMinutes: 30,
    enableEmail: false,
    smtpHost: 'smtp.gmail.com',
    smtpPort: 587,
    smtpUser: '',
    smtpPass: '',
    smtpFromName: 'Paka Kale Wellness Drinks',
    enableWhatsapp: false,
    waPhoneNumberId: '',
    waAccessToken: '',
    waTemplateName: '',
    enableSms: false,
    smsProvider: 'fast2sms',
    fast2smsApiKey: '',
    twilioAccountSid: '',
    twilioAuthToken: '',
    twilioFromNumber: '',
  });
  const [statusFlags, setStatusFlags] = useState({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testTarget, setTestTarget] = useState('');
  const [testing, setTesting] = useState('');
  const { showToast } = useToast();

  useEffect(() => {
    (async () => {
      try {
        const res = await api.adminGetOtpSettings();
        const s = res.settings;
        setStatusFlags(s);
        setForm({
          defaultChannel: s.defaultChannel,
          otpExpiryMinutes: s.otpExpiryMinutes,
          enableEmail: s.enableEmail,
          smtpHost: s.smtpHost,
          smtpPort: s.smtpPort,
          smtpUser: s.smtpUser,
          smtpPass: '',
          smtpFromName: s.smtpFromName,
          enableWhatsapp: s.enableWhatsapp,
          waPhoneNumberId: s.waPhoneNumberId,
          waAccessToken: '',
          waTemplateName: s.waTemplateName,
          enableSms: s.enableSms,
          smsProvider: s.smsProvider,
          fast2smsApiKey: '',
          twilioAccountSid: s.twilioAccountSid,
          twilioAuthToken: '',
          twilioFromNumber: s.twilioFromNumber,
        });
      } catch (err) {
        showToast(err.message || 'Could not load OTP delivery settings.', 'error');
      } finally {
        setLoading(false);
      }
    })();
  }, [showToast]);

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await api.adminUpdateOtpSettings(form);
      setStatusFlags(res.settings);
      setForm((f) => ({
        ...f,
        smtpPass: '',
        waAccessToken: '',
        fast2smsApiKey: '',
        twilioAuthToken: '',
      }));
      showToast('Automatic OTP delivery settings saved securely!');
    } catch (err) {
      showToast(err.message || 'Failed to save OTP settings.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleTest = async (channel) => {
    setTesting(channel);
    try {
      const res = await api.adminTestOtpSettings({ channel, target: testTarget });
      showToast(res.message);
    } catch (err) {
      showToast(err.message || `Test ${channel} failed.`, 'error');
    } finally {
      setTesting('');
    }
  };

  const statusPill = (ok) => (
    <span
      className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${
        ok
          ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
          : 'bg-amber-50 text-amber-800 border-amber-200'
      }`}
    >
      {ok ? <CheckCircle2 className="w-3 h-3" /> : <AlertCircle className="w-3 h-3" />}
      {ok ? 'Live & Configured' : 'Not Configured'}
    </span>
  );

  if (loading) {
    return (
      <div className="bg-white rounded-3xl border border-millet-200 p-10 text-center text-sm text-forest-600">
        Loading OTP delivery settings…
      </div>
    );
  }

  return (
    <form onSubmit={handleSave} className="space-y-6">
      {/* Intro & Security guarantee */}
      <div className="bg-forest-900 text-millet-50 rounded-3xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3.5">
          <div className="w-11 h-11 rounded-2xl bg-turmeric-500 text-white flex items-center justify-center shrink-0">
            <ShieldCheck className="w-6 h-6" />
          </div>
          <div>
            <h2 className="font-display text-xl font-semibold text-white">
              Automatic Hidden OTP Delivery
            </h2>
            <p className="text-xs text-forest-200 mt-1 max-w-2xl leading-relaxed">
              OTPs are hashed with <code>scrypt</code> and <strong>never visible</strong> to Admins
              or on any webpage. Connect Gmail, WhatsApp Cloud API, or Normal SMS below so codes
              are sent automatically and privately straight to the customer when you dispatch an order.
            </p>
          </div>
        </div>

        <div className="shrink-0 space-y-2 text-xs">
          <label className="block text-[10px] uppercase tracking-wider text-turmeric-400 font-bold">
            Default Dispatch Channel
          </label>
          <select
            value={form.defaultChannel}
            onChange={(e) => setForm({ ...form, defaultChannel: e.target.value })}
            className="px-3 py-2 rounded-xl bg-forest-800 border border-forest-600 text-white text-xs font-semibold focus:outline-none"
          >
            <option value="auto">Auto (Best Configured)</option>
            <option value="email">Email Only</option>
            <option value="whatsapp">WhatsApp Only</option>
            <option value="sms">Normal SMS Only</option>
            <option value="all">All Configured Channels</option>
          </select>
        </div>
      </div>

      {/* 3 Provider Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* EMAIL / GMAIL */}
        <div className="bg-white rounded-3xl border border-millet-200 p-6 shadow-soft space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 font-display text-lg font-semibold text-forest-900">
              <Mail className="w-5 h-5 text-rose-600" />
              Email (Gmail SMTP)
            </div>
            {statusPill(statusFlags.isEmailConfigured)}
          </div>

          <label className="flex items-center gap-2 text-xs font-semibold text-forest-800 cursor-pointer">
            <input
              type="checkbox"
              checked={form.enableEmail}
              onChange={(e) => setForm({ ...form, enableEmail: e.target.checked })}
              className="w-4 h-4 accent-forest-800 rounded"
            />
            Enable automatic Email OTP
          </label>

          <div className="space-y-2.5 text-xs">
            <div className="grid grid-cols-3 gap-2">
              <div className="col-span-2">
                <label className="block font-semibold text-forest-700 mb-1">SMTP Host</label>
                <input
                  type="text"
                  value={form.smtpHost}
                  onChange={(e) => setForm({ ...form, smtpHost: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-millet-300"
                />
              </div>
              <div>
                <label className="block font-semibold text-forest-700 mb-1">Port</label>
                <input
                  type="number"
                  value={form.smtpPort}
                  onChange={(e) => setForm({ ...form, smtpPort: Number(e.target.value) })}
                  className="w-full px-3 py-2 rounded-xl border border-millet-300"
                />
              </div>
            </div>
            <div>
              <label className="block font-semibold text-forest-700 mb-1">Gmail / Sender Email</label>
              <input
                type="email"
                value={form.smtpUser}
                onChange={(e) => setForm({ ...form, smtpUser: e.target.value })}
                placeholder="yourstore@gmail.com"
                className="w-full px-3 py-2 rounded-xl border border-millet-300"
              />
            </div>
            <div>
              <label className="block font-semibold text-forest-700 mb-1">
                Google App Password {statusFlags.hasSmtpPass && <span className="text-emerald-700">(Saved)</span>}
              </label>
              <input
                type="password"
                value={form.smtpPass}
                onChange={(e) => setForm({ ...form, smtpPass: e.target.value })}
                placeholder={statusFlags.hasSmtpPass ? 'Leave blank to keep saved password' : '16-char Gmail App Password'}
                className="w-full px-3 py-2 rounded-xl border border-millet-300"
              />
            </div>
            <p className="text-[11px] text-forest-500 leading-relaxed">
              Tip: Free &amp; instant! Enable 2-Step Verification on Gmail → create an App Password → paste above.
            </p>
          </div>
        </div>

        {/* WHATSAPP CLOUD API */}
        <div className="bg-white rounded-3xl border border-millet-200 p-6 shadow-soft space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 font-display text-lg font-semibold text-forest-900">
              <MessageCircle className="w-5 h-5 text-emerald-600" />
              WhatsApp API
            </div>
            {statusPill(statusFlags.isWhatsappConfigured)}
          </div>

          <label className="flex items-center gap-2 text-xs font-semibold text-forest-800 cursor-pointer">
            <input
              type="checkbox"
              checked={form.enableWhatsapp}
              onChange={(e) => setForm({ ...form, enableWhatsapp: e.target.checked })}
              className="w-4 h-4 accent-forest-800 rounded"
            />
            Enable automatic WhatsApp OTP
          </label>

          <div className="space-y-2.5 text-xs">
            <div>
              <label className="block font-semibold text-forest-700 mb-1">Meta Phone Number ID</label>
              <input
                type="text"
                value={form.waPhoneNumberId}
                onChange={(e) => setForm({ ...form, waPhoneNumberId: e.target.value })}
                placeholder="e.g. 109234567890123"
                className="w-full px-3 py-2 rounded-xl border border-millet-300 font-mono"
              />
            </div>
            <div>
              <label className="block font-semibold text-forest-700 mb-1">
                Permanent Access Token {statusFlags.hasWaToken && <span className="text-emerald-700">(Saved)</span>}
              </label>
              <input
                type="password"
                value={form.waAccessToken}
                onChange={(e) => setForm({ ...form, waAccessToken: e.target.value })}
                placeholder={statusFlags.hasWaToken ? 'Leave blank to keep saved token' : 'EAAG...'}
                className="w-full px-3 py-2 rounded-xl border border-millet-300 font-mono"
              />
            </div>
            <div>
              <label className="block font-semibold text-forest-700 mb-1">
                Template Name (optional)
              </label>
              <input
                type="text"
                value={form.waTemplateName}
                onChange={(e) => setForm({ ...form, waTemplateName: e.target.value })}
                placeholder="e.g. delivery_otp"
                className="w-full px-3 py-2 rounded-xl border border-millet-300"
              />
            </div>
            <p className="text-[11px] text-forest-500 leading-relaxed">
              Uses official Meta WhatsApp Business Cloud API so customers receive OTP messages directly on WhatsApp.
            </p>
          </div>
        </div>

        {/* NORMAL SMS */}
        <div className="bg-white rounded-3xl border border-millet-200 p-6 shadow-soft space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 font-display text-lg font-semibold text-forest-900">
              <Smartphone className="w-5 h-5 text-sky-600" />
              Normal SMS
            </div>
            {statusPill(statusFlags.isSmsConfigured)}
          </div>

          <label className="flex items-center gap-2 text-xs font-semibold text-forest-800 cursor-pointer">
            <input
              type="checkbox"
              checked={form.enableSms}
              onChange={(e) => setForm({ ...form, enableSms: e.target.checked })}
              className="w-4 h-4 accent-forest-800 rounded"
            />
            Enable automatic Normal SMS OTP
          </label>

          <div className="space-y-2.5 text-xs">
            <div>
              <label className="block font-semibold text-forest-700 mb-1">SMS Provider</label>
              <select
                value={form.smsProvider}
                onChange={(e) => setForm({ ...form, smsProvider: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-millet-300 bg-white"
              >
                <option value="fast2sms">Fast2SMS (India)</option>
                <option value="twilio">Twilio SMS</option>
              </select>
            </div>

            {form.smsProvider === 'fast2sms' ? (
              <div>
                <label className="block font-semibold text-forest-700 mb-1">
                  Fast2SMS API Key {statusFlags.hasFast2smsKey && <span className="text-emerald-700">(Saved)</span>}
                </label>
                <input
                  type="password"
                  value={form.fast2smsApiKey}
                  onChange={(e) => setForm({ ...form, fast2smsApiKey: e.target.value })}
                  placeholder={statusFlags.hasFast2smsKey ? 'Leave blank to keep saved key' : 'Paste Fast2SMS API Key'}
                  className="w-full px-3 py-2 rounded-xl border border-millet-300 font-mono"
                />
              </div>
            ) : (
              <>
                <input
                  type="text"
                  value={form.twilioAccountSid}
                  onChange={(e) => setForm({ ...form, twilioAccountSid: e.target.value })}
                  placeholder="Twilio Account SID (AC...)"
                  className="w-full px-3 py-2 rounded-xl border border-millet-300 font-mono"
                />
                <input
                  type="password"
                  value={form.twilioAuthToken}
                  onChange={(e) => setForm({ ...form, twilioAuthToken: e.target.value })}
                  placeholder={statusFlags.hasTwilioAuthToken ? 'Auth Token saved (leave blank)' : 'Twilio Auth Token'}
                  className="w-full px-3 py-2 rounded-xl border border-millet-300 font-mono"
                />
                <input
                  type="text"
                  value={form.twilioFromNumber}
                  onChange={(e) => setForm({ ...form, twilioFromNumber: e.target.value })}
                  placeholder="From Number (+1...)"
                  className="w-full px-3 py-2 rounded-xl border border-millet-300 font-mono"
                />
              </>
            )}

            <p className="text-[11px] text-forest-500 leading-relaxed">
              Sends standard SMS text messages directly to any Indian mobile phone (even without internet/WhatsApp).
            </p>
          </div>
        </div>
      </div>

      {/* Save + Expiry + Live Test Bar */}
      <div className="bg-white rounded-3xl border border-millet-200 p-5 shadow-soft flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3 text-xs">
          <label className="font-semibold text-forest-800">OTP Expiry (mins):</label>
          <input
            type="number"
            min={5}
            max={180}
            value={form.otpExpiryMinutes}
            onChange={(e) => setForm({ ...form, otpExpiryMinutes: Number(e.target.value) })}
            className="w-20 px-3 py-2 rounded-xl border border-millet-300 font-bold tabular-nums"
          />
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-forest-800 hover:bg-forest-700 text-millet-50 font-semibold"
          >
            <Save className="w-4 h-4" />
            {saving ? 'Saving…' : 'Save OTP Settings'}
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            type="text"
            value={testTarget}
            onChange={(e) => setTestTarget(e.target.value)}
            placeholder="Test email or +91 phone…"
            className="px-3.5 py-2 rounded-full border border-millet-300 text-xs w-52 focus:outline-none focus:ring-2 focus:ring-forest-600"
          />
          {['email', 'whatsapp', 'sms'].map((ch) => (
            <button
              type="button"
              key={ch}
              disabled={Boolean(testing)}
              onClick={() => handleTest(ch)}
              className="inline-flex items-center gap-1 px-3 py-2 rounded-full bg-millet-100 hover:bg-millet-200 text-forest-900 text-[11px] font-semibold uppercase"
            >
              <Send className="w-3 h-3" />
              {testing === ch ? 'Sending…' : `Test ${ch}`}
            </button>
          ))}
        </div>
      </div>
    </form>
  );
}
