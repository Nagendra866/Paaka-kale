import React, { useEffect, useState } from 'react';
import {
  X,
  ShieldCheck,
  Smartphone,
  CreditCard,
  Landmark,
  CheckCircle2,
  Loader2,
  Lock,
  Copy,
  Clock,
  Sparkles,
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { formatINR } from '../lib/constants';
import { api } from '../lib/api';
import { useToast } from '../context/ToastContext';

const UPI_APPS = [
  { id: 'Google Pay', tag: 'GPay' },
  { id: 'PhonePe', tag: 'PhonePe' },
  { id: 'Paytm', tag: 'Paytm' },
  { id: 'BHIM UPI', tag: 'BHIM' },
];

const BANKS = [
  'HDFC Bank',
  'ICICI Bank',
  'State Bank of India',
  'Axis Bank',
  'Canara Bank',
  'Kotak Mahindra Bank',
];

function formatCardNumber(val) {
  return val
    .replace(/\D/g, '')
    .slice(0, 16)
    .replace(/(\d{4})(?=\d)/g, '$1 ');
}

function formatExpiry(val) {
  const digits = val.replace(/\D/g, '').slice(0, 4);
  if (digits.length >= 3) return `${digits.slice(0, 2)}/${digits.slice(2)}`;
  return digits;
}

export default function PaymentModal({ order, onClose, onSuccess }) {
  const [settings, setSettings] = useState(null);
  const [loadingSettings, setLoadingSettings] = useState(true);
  const [method, setMethod] = useState('direct_upi');

  // Direct UPI / Bank Transfer UTR fields
  const [utrNumber, setUtrNumber] = useState('');
  const [senderName, setSenderName] = useState(order?.delivery?.name || '');

  // Demo gateway fields
  const [upiApp, setUpiApp] = useState('Google Pay');
  const [upiId, setUpiId] = useState('customer@okicici');
  const [cardNumber, setCardNumber] = useState('4532 8891 2044 4821');
  const [cardName, setCardName] = useState(order?.delivery?.name || '');
  const [expiry, setExpiry] = useState('08/28');
  const [cvv, setCvv] = useState('412');
  const [bank, setBank] = useState('HDFC Bank');

  const [phase, setPhase] = useState('form'); // form | processing | success
  const [error, setError] = useState('');
  const [paidResult, setPaidResult] = useState(null);
  const { showToast } = useToast();

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await api.getPaymentSettings();
        if (!active) return;
        setSettings(res.settings);
        if (res.settings?.enableDirectUpi && res.settings?.hasUpiId) {
          setMethod('direct_upi');
        } else if (res.settings?.enableBankTransfer && res.settings?.hasBankDetails) {
          setMethod('bank_transfer');
        } else if (res.settings?.enableDemoGateway) {
          setMethod('upi');
        } else {
          setMethod('direct_upi');
        }
      } catch {
        // fall back to demo
      } finally {
        if (active) setLoadingSettings(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const copyText = (label, value) => {
    navigator.clipboard?.writeText(value);
    showToast(`${label} copied`);
  };

  // Real standard NPCI UPI deep link — scannable in GPay / PhonePe / Paytm / BHIM!
  const upiPayUri = settings?.hasUpiId
    ? `upi://pay?pa=${encodeURIComponent(settings.upiId)}&pn=${encodeURIComponent(
        settings.businessName || 'Paka Kale Wellness Drinks'
      )}&am=${encodeURIComponent(String(order.totalAmount))}&cu=INR&tn=${encodeURIComponent(
        `Order ${order.orderNumber}`
      )}`
    : '';

  const handlePay = async (e) => {
    e.preventDefault();
    setError('');
    setPhase('processing');

    try {
      const payload = { method };
      if (method === 'direct_upi') {
        payload.utrNumber = utrNumber;
      } else if (method === 'bank_transfer') {
        payload.utrNumber = utrNumber;
        payload.senderName = senderName;
      } else if (method === 'upi') {
        payload.upiApp = upiApp;
        payload.upiId = upiId;
      } else if (method === 'card') {
        payload.cardNumber = cardNumber;
        payload.cardName = cardName;
        payload.expiry = expiry;
        payload.cvv = cvv;
      } else {
        payload.bank = bank;
      }

      await new Promise((r) => setTimeout(r, 900));
      const data = await api.payOrder(order.id, payload);
      setPaidResult(data);
      setPhase('success');
    } catch (err) {
      setPhase('form');
      setError(err.message || 'Payment submission failed. Please check details.');
    }
  };

  const availableTabs = [];
  if (settings?.enableDirectUpi) {
    availableTabs.push({ id: 'direct_upi', label: 'Direct UPI / QR', icon: Smartphone });
  }
  if (settings?.enableBankTransfer) {
    availableTabs.push({ id: 'bank_transfer', label: 'Bank Transfer', icon: Landmark });
  }
  if (settings?.enableDemoGateway !== false) {
    availableTabs.push({ id: 'card', label: 'Card (Demo)', icon: CreditCard });
    if (!settings?.hasUpiId) {
      availableTabs.push({ id: 'upi', label: 'Demo UPI', icon: Sparkles });
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 no-print">
      <div className="absolute inset-0 bg-forest-900/60 backdrop-blur-sm" />

      <div className="relative bg-white rounded-3xl max-w-lg w-full max-h-[92vh] overflow-y-auto shadow-2xl border border-millet-200">
        {/* Top bar */}
        <div className="bg-forest-900 text-millet-50 px-6 py-4 flex items-center justify-between sticky top-0 z-10">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold text-turmeric-400">
              <Lock className="w-3.5 h-3.5" />
              Paka Kale Secure Checkout
            </div>
            <div className="font-display text-xl font-semibold mt-0.5 tabular-nums">
              {formatINR(order.totalAmount)}
            </div>
            <div className="text-[11px] text-forest-200">Order {order.orderNumber}</div>
          </div>
          {phase === 'form' && (
            <button
              onClick={onClose}
              className="p-2 rounded-full bg-forest-800 hover:bg-forest-700 text-millet-50"
              aria-label="Close payment"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Form state */}
        {phase === 'form' && (
          <form onSubmit={handlePay} className="p-6 space-y-5">
            {loadingSettings ? (
              <div className="py-10 text-center text-sm text-forest-600">
                Loading store payment options…
              </div>
            ) : (
              <>
                {/* Method Tabs */}
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {availableTabs.map((tab) => {
                    const Icon = tab.icon;
                    const active = method === tab.id;
                    return (
                      <button
                        type="button"
                        key={tab.id}
                        onClick={() => {
                          setMethod(tab.id);
                          setError('');
                        }}
                        className={`flex flex-col items-center gap-1 py-2.5 px-2 rounded-2xl border text-[11px] font-semibold transition-all ${
                          active
                            ? 'bg-forest-800 text-millet-50 border-forest-800 shadow-sm'
                            : 'bg-millet-50 text-forest-800 border-millet-200 hover:border-forest-500'
                        }`}
                      >
                        <Icon className="w-4 h-4" />
                        {tab.label}
                      </button>
                    );
                  })}
                </div>

                {/* Direct-to-Bank UPI QR */}
                {method === 'direct_upi' && (
                  <div className="space-y-4">
                    {settings?.hasUpiId ? (
                      <>
                        <div className="rounded-2xl bg-forest-50 border border-forest-200 p-4 flex flex-col sm:flex-row items-center gap-4">
                          <div className="bg-white p-2.5 rounded-2xl border border-millet-200 shadow-sm shrink-0">
                            <QRCodeSVG value={upiPayUri} size={118} level="M" />
                          </div>
                          <div className="text-xs space-y-2 text-center sm:text-left">
                            <div className="font-bold text-forest-900">
                              Scan with GPay, PhonePe, Paytm or BHIM
                            </div>
                            <div className="text-forest-700">
                              Pays <strong>{formatINR(order.totalAmount)}</strong> directly to{' '}
                              <strong>{settings.businessName}</strong>’s bank account.
                            </div>
                            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white border border-forest-200 font-mono text-[11px] font-bold text-forest-900">
                              <span>{settings.upiId}</span>
                              <button
                                type="button"
                                onClick={() => copyText('UPI ID', settings.upiId)}
                                className="text-forest-600 hover:text-forest-900"
                              >
                                <Copy className="w-3.5 h-3.5" />
                              </button>
                            </div>
                            <div>
                              <a
                                href={upiPayUri}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-forest-800 text-millet-50 text-[11px] font-semibold hover:bg-forest-700"
                              >
                                Open UPI App on Phone
                              </a>
                            </div>
                          </div>
                        </div>

                        <div>
                          <label className="block text-xs font-semibold text-forest-800 mb-1">
                            Enter 12-Digit UPI Transaction / UTR Reference ID
                          </label>
                          <input
                            type="text"
                            required
                            value={utrNumber}
                            onChange={(e) => setUtrNumber(e.target.value)}
                            placeholder="e.g., 436281904512"
                            className="w-full px-4 py-2.5 rounded-xl border border-millet-300 font-mono text-sm focus:outline-none focus:ring-2 focus:ring-forest-600"
                          />
                          <p className="text-[11px] text-forest-600 mt-1">
                            After completing the UPI transfer, paste the UTR/Ref ID shown in your
                            app so the store admin can verify receipt in their bank account.
                          </p>
                        </div>
                      </>
                    ) : (
                      <div className="rounded-2xl bg-amber-50 border border-amber-200 p-4 text-xs text-amber-900 space-y-1">
                        <div className="font-bold">Merchant UPI ID not configured yet</div>
                        <p>
                          The store owner can add their bank-linked UPI ID in{' '}
                          <strong>Admin Panel → Bank &amp; Payment Settings</strong> so customers
                          can scan and pay directly to their bank account.
                        </p>
                      </div>
                    )}
                  </div>
                )}

                {/* Direct Bank Transfer (NEFT / IMPS / RTGS) */}
                {method === 'bank_transfer' && (
                  <div className="space-y-4">
                    {settings?.hasBankDetails ? (
                      <>
                        <div className="rounded-2xl bg-millet-50 border border-millet-200 p-4 text-xs space-y-2.5">
                          <div className="font-bold text-forest-900 text-sm">
                            Transfer Directly via IMPS / NEFT
                          </div>
                          {[
                            { label: 'Beneficiary', val: settings.accountHolder || settings.businessName },
                            { label: 'Bank Name', val: settings.bankName },
                            { label: 'Account Number', val: settings.accountNumber, mono: true },
                            { label: 'IFSC Code', val: settings.ifscCode, mono: true },
                            settings.branch ? { label: 'Branch', val: settings.branch } : null,
                          ]
                            .filter(Boolean)
                            .map((row) => (
                              <div key={row.label} className="flex items-center justify-between gap-2">
                                <span className="text-forest-600">{row.label}</span>
                                <span
                                  className={`font-semibold text-forest-900 inline-flex items-center gap-1.5 ${
                                    row.mono ? 'font-mono' : ''
                                  }`}
                                >
                                  {row.val}
                                  <button
                                    type="button"
                                    onClick={() => copyText(row.label, row.val)}
                                    className="text-forest-500 hover:text-forest-900"
                                  >
                                    <Copy className="w-3 h-3" />
                                  </button>
                                </span>
                              </div>
                            ))}
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div>
                            <label className="block text-xs font-semibold text-forest-800 mb-1">
                              Sender Account Name
                            </label>
                            <input
                              type="text"
                              value={senderName}
                              onChange={(e) => setSenderName(e.target.value)}
                              required
                              className="w-full px-3.5 py-2.5 rounded-xl border border-millet-300 text-xs focus:outline-none focus:ring-2 focus:ring-forest-600"
                            />
                          </div>
                          <div>
                            <label className="block text-xs font-semibold text-forest-800 mb-1">
                              UTR / Transaction Ref #
                            </label>
                            <input
                              type="text"
                              required
                              value={utrNumber}
                              onChange={(e) => setUtrNumber(e.target.value)}
                              placeholder="IMPS / NEFT Ref #"
                              className="w-full px-3.5 py-2.5 rounded-xl border border-millet-300 font-mono text-xs focus:outline-none focus:ring-2 focus:ring-forest-600"
                            />
                          </div>
                        </div>
                      </>
                    ) : (
                      <div className="rounded-2xl bg-amber-50 border border-amber-200 p-4 text-xs text-amber-900 space-y-1">
                        <div className="font-bold">Bank Account Details not added yet</div>
                        <p>
                          Sign in to the Admin Portal and add your Account Number, Bank Name &amp;
                          IFSC under <strong>Bank &amp; Payment Settings</strong>.
                        </p>
                      </div>
                    )}
                  </div>
                )}

                {/* Demo UPI */}
                {method === 'upi' && (
                  <div className="space-y-3.5">
                    <div className="rounded-xl bg-amber-50 border border-amber-200 px-3.5 py-2 text-[11px] text-amber-900">
                      <strong>Demo Mode:</strong> Simulated instant payment for testing order flow.
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {UPI_APPS.map((app) => (
                        <button
                          type="button"
                          key={app.id}
                          onClick={() => setUpiApp(app.id)}
                          className={`px-3 py-1.5 rounded-full text-xs font-semibold border ${
                            upiApp === app.id
                              ? 'bg-turmeric-500 text-white border-turmeric-500'
                              : 'bg-white text-forest-800 border-millet-300'
                          }`}
                        >
                          {app.tag}
                        </button>
                      ))}
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-forest-800 mb-1">
                        Demo UPI ID
                      </label>
                      <input
                        type="text"
                        value={upiId}
                        onChange={(e) => setUpiId(e.target.value)}
                        required
                        className="w-full px-4 py-2.5 rounded-xl border border-millet-300 text-sm focus:outline-none focus:ring-2 focus:ring-forest-600"
                      />
                    </div>
                  </div>
                )}

                {/* Demo Card */}
                {method === 'card' && (
                  <div className="space-y-3">
                    <div className="rounded-xl bg-amber-50 border border-amber-200 px-3.5 py-2 text-[11px] text-amber-900">
                      <strong>Demo Card Mode:</strong> For automated real card payouts directly to
                      your bank, connect Razorpay / Cashfree keys (see Admin Payment Settings).
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-forest-800 mb-1">
                        Card Number
                      </label>
                      <input
                        type="text"
                        value={cardNumber}
                        onChange={(e) => setCardNumber(formatCardNumber(e.target.value))}
                        required
                        className="w-full px-4 py-2.5 rounded-xl border border-millet-300 font-mono text-sm focus:outline-none focus:ring-2 focus:ring-forest-600"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-forest-800 mb-1">
                        Name on Card
                      </label>
                      <input
                        type="text"
                        value={cardName}
                        onChange={(e) => setCardName(e.target.value)}
                        required
                        className="w-full px-4 py-2.5 rounded-xl border border-millet-300 text-sm focus:outline-none focus:ring-2 focus:ring-forest-600"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-semibold text-forest-800 mb-1">
                          Expiry (MM/YY)
                        </label>
                        <input
                          type="text"
                          value={expiry}
                          onChange={(e) => setExpiry(formatExpiry(e.target.value))}
                          required
                          className="w-full px-4 py-2.5 rounded-xl border border-millet-300 font-mono text-sm focus:outline-none focus:ring-2 focus:ring-forest-600"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-forest-800 mb-1">
                          CVV
                        </label>
                        <input
                          type="password"
                          value={cvv}
                          onChange={(e) => setCvv(e.target.value.replace(/\D/g, '').slice(0, 4))}
                          required
                          className="w-full px-4 py-2.5 rounded-xl border border-millet-300 font-mono text-sm focus:outline-none focus:ring-2 focus:ring-forest-600"
                        />
                      </div>
                    </div>
                  </div>
                )}

                {method === 'netbanking' && (
                  <div className="grid grid-cols-2 gap-2">
                    {BANKS.map((b) => (
                      <button
                        type="button"
                        key={b}
                        onClick={() => setBank(b)}
                        className={`px-3 py-2.5 rounded-xl border text-xs font-semibold text-left ${
                          bank === b
                            ? 'bg-forest-50 border-forest-700 text-forest-900'
                            : 'bg-white border-millet-300 text-forest-700'
                        }`}
                      >
                        {b}
                      </button>
                    ))}
                  </div>
                )}

                {error && (
                  <div className="rounded-xl bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-xs font-medium text-rose-700">
                    {error}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={
                    (method === 'direct_upi' && !settings?.hasUpiId) ||
                    (method === 'bank_transfer' && !settings?.hasBankDetails)
                  }
                  className="w-full py-3.5 rounded-full bg-forest-800 hover:bg-forest-700 disabled:bg-stone-300 text-millet-50 font-semibold text-sm flex items-center justify-center gap-2 shadow-soft transition-colors"
                >
                  <ShieldCheck className="w-4 h-4" />
                  {method === 'direct_upi' || method === 'bank_transfer'
                    ? `Submit Payment Reference (${formatINR(order.totalAmount)})`
                    : `Pay ${formatINR(order.totalAmount)} (Demo)`}
                </button>
              </>
            )}
          </form>
        )}

        {/* Processing */}
        {phase === 'processing' && (
          <div className="p-10 text-center space-y-4">
            <div className="w-16 h-16 mx-auto rounded-full bg-forest-50 flex items-center justify-center">
              <Loader2 className="w-8 h-8 text-forest-700 animate-spin" />
            </div>
            <h3 className="font-display text-2xl font-semibold text-forest-900">
              Recording Payment…
            </h3>
            <p className="text-sm text-forest-600 max-w-xs mx-auto">
              Saving your transaction details securely with Paka Kale.
            </p>
          </div>
        )}

        {/* Success */}
        {phase === 'success' && paidResult && (
          <div className="p-8 text-center space-y-4">
            <div
              className={`w-16 h-16 mx-auto rounded-full flex items-center justify-center ${
                paidResult.pendingVerification ? 'bg-sky-100' : 'bg-emerald-100'
              }`}
            >
              {paidResult.pendingVerification ? (
                <Clock className="w-8 h-8 text-sky-700" />
              ) : (
                <CheckCircle2 className="w-9 h-9 text-emerald-700" />
              )}
            </div>
            <div>
              <div
                className={`text-xs font-bold uppercase tracking-widest ${
                  paidResult.pendingVerification ? 'text-sky-700' : 'text-emerald-700'
                }`}
              >
                {paidResult.pendingVerification ? 'Submitted for Bank Verification' : 'Payment Successful'}
              </div>
              <h3 className="font-display text-2xl font-semibold text-forest-900 mt-1">
                {paidResult.pendingVerification ? 'Thank You! Verifying Payment' : 'Order Confirmed!'}
              </h3>
              <p className="text-sm text-forest-600 mt-1">
                {paidResult.pendingVerification
                  ? 'We received your UTR reference. Our admin will confirm the credit in our bank account and start preparing your drinks!'
                  : 'Our Siridhanya kitchen has received your order and will prepare it fresh.'}
              </p>
            </div>

            <div className="rounded-2xl bg-millet-50 border border-millet-200 p-4 text-left text-xs space-y-2">
              <div className="flex justify-between">
                <span className="text-forest-600">Order Number</span>
                <span className="font-mono font-bold text-forest-900">
                  {paidResult.order.orderNumber}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-forest-600">Reference ID</span>
                <span className="font-mono font-semibold text-forest-900">
                  {paidResult.order.payment?.utrNumber || paidResult.transactionRef}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-forest-600">Amount</span>
                <span className="font-bold text-forest-900 tabular-nums">
                  {formatINR(paidResult.order.totalAmount)}
                </span>
              </div>
            </div>

            <button
              onClick={() => onSuccess(paidResult.order)}
              className="w-full py-3.5 rounded-full bg-forest-800 hover:bg-forest-700 text-millet-50 font-semibold text-sm shadow-soft transition-colors"
            >
              Track Live Order Status →
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
