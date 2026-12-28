import React, { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Check,
  CreditCard,
  MapPin,
  Printer,
  RefreshCw,
  Receipt,
  XCircle,
  Clock,
  ShieldCheck,
  KeyRound,
} from 'lucide-react';
import { api } from '../lib/api';
import { formatDateTime, formatINR, ORDER_STEPS } from '../lib/constants';
import { useToast } from '../context/ToastContext';
import { OrderStatusBadge, PaymentStatusBadge } from '../components/StatusBadge';
import PaymentModal from '../components/PaymentModal';

export default function OrderTrackPage() {
  const { id } = useParams();
  const [order, setOrder] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [showPay, setShowPay] = useState(false);
  const { showToast } = useToast();

  const fetchOrder = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      try {
        const data = await api.getOrder(id);
        setOrder(data.order);
        setError('');
      } catch (err) {
        setError(err.message || 'Could not load order.');
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [id]
  );

  useEffect(() => {
    fetchOrder();
    const timer = setInterval(() => fetchOrder(true), 4000);
    return () => clearInterval(timer);
  }, [fetchOrder]);

  if (loading) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-14 space-y-4">
        <div className="h-40 bg-white rounded-3xl border border-millet-200 animate-pulse" />
        <div className="h-64 bg-white rounded-3xl border border-millet-200 animate-pulse" />
      </div>
    );
  }

  if (error || !order) {
    return (
      <div className="max-w-xl mx-auto px-4 py-20 text-center">
        <h2 className="font-display text-2xl font-semibold text-forest-900">
          {error || 'Order not found'}
        </h2>
        <Link
          to="/orders"
          className="inline-flex mt-5 px-5 py-2.5 rounded-full bg-forest-800 text-millet-50 text-sm font-semibold"
        >
          Back to My Orders
        </Link>
      </div>
    );
  }

  const currentStep = order.statusMeta?.step ?? 0;
  const isCancelled = order.status === 'cancelled';
  const awaitingBankVerify = order.payment?.verificationStatus === 'pending_verification';

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-6">
      {/* Top action bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 no-print">
        <Link
          to="/orders"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-forest-700 hover:text-forest-900"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Orders List
        </Link>
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-[11px] font-semibold">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
            Live Tracking
          </span>
          <button
            onClick={() => fetchOrder(false)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white border border-millet-300 text-forest-800 text-xs font-semibold hover:bg-millet-50"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Refresh
          </button>
          <button
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white border border-millet-300 text-forest-800 text-xs font-semibold hover:bg-millet-50"
          >
            <Printer className="w-3.5 h-3.5" />
            Receipt
          </button>
        </div>
      </div>

      {/* Hidden Delivery Verification OTP Notice (NEVER displays OTP on screen) */}
      {order.hasDeliveryOtp && order.status !== 'delivered' && !isCancelled && (
        <div className="rounded-3xl bg-forest-900 text-millet-50 p-6 shadow-elevated border border-forest-700 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-4">
            <div className="w-12 h-12 rounded-2xl bg-turmeric-500 text-white flex items-center justify-center shrink-0">
              <KeyRound className="w-6 h-6" />
            </div>
            <div>
              <div className="text-[11px] font-bold uppercase tracking-[0.2em] text-turmeric-400">
                Hidden OTP Security Enabled
              </div>
              <h2 className="font-display text-xl font-semibold text-white mt-0.5">
                Check your private Email, WhatsApp, or SMS for your OTP
              </h2>
              <p className="text-xs text-forest-200 mt-1">
                For your security, the 6-digit delivery code is <strong>not shown on screen</strong>.
                {order.deliveryOtpSentTo && (
                  <span>
                    {' '}
                    Sent to <strong className="text-white">{order.deliveryOtpSentTo}</strong>.
                  </span>
                )}{' '}
                Read it to your delivery partner only after receiving your drinks.
              </p>
            </div>
          </div>

          <div className="px-4 py-2.5 rounded-2xl bg-forest-800 border border-turmeric-400/40 text-xs font-semibold text-turmeric-300 shrink-0 text-center">
            <div className="font-mono text-lg tracking-[0.3em] text-white">••••••</div>
            <div className="text-[10px] uppercase tracking-wider mt-0.5">
              {order.deliveryOtpStatus === 'sent' ? 'Privately Delivered' : 'Hidden Code Ready'}
            </div>
          </div>
        </div>
      )}

      {order.status === 'delivered' && order.deliveryOtpVerifiedAt && (
        <div className="rounded-2xl bg-emerald-50 border border-emerald-200 px-5 py-3.5 flex items-center gap-3 text-emerald-900 text-xs font-semibold">
          <ShieldCheck className="w-5 h-5 text-emerald-700 shrink-0" />
          Delivery safely verified using customer OTP on {formatDateTime(order.deliveryOtpVerifiedAt)}.
        </div>
      )}

      {/* Main Header & Live Stepper */}
      <div className="bg-white rounded-3xl border border-millet-200 p-6 sm:p-8 shadow-soft space-y-7">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="text-xs font-bold uppercase tracking-[0.18em] text-turmeric-600">
              Paka Kale Order Tracker
            </div>
            <h1 className="font-display text-3xl font-semibold text-forest-900 mt-1 flex items-center gap-3 flex-wrap">
              <span className="font-mono">{order.orderNumber}</span>
              <OrderStatusBadge status={order.status} />
            </h1>
            <p className="text-xs text-forest-600 mt-1 flex items-center gap-2 flex-wrap">
              <Clock className="w-3.5 h-3.5" />
              Placed {formatDateTime(order.createdAt)} • Slot: {order.delivery.slot}
            </p>
          </div>

          {order.paymentStatus === 'pending' && !awaitingBankVerify && !isCancelled && (
            <button
              onClick={() => setShowPay(true)}
              className="inline-flex items-center gap-2 px-5 py-3 rounded-full bg-turmeric-500 hover:bg-turmeric-600 text-white text-sm font-semibold shadow-soft no-print"
            >
              <CreditCard className="w-4 h-4" />
              Pay Now ({formatINR(order.totalAmount)})
            </button>
          )}
        </div>

        {/* Stepper */}
        {isCancelled ? (
          <div className="rounded-2xl bg-rose-50 border border-rose-200 p-5 flex items-center gap-3 text-rose-800">
            <XCircle className="w-7 h-7 shrink-0" />
            <div>
              <div className="font-semibold text-sm">This order was cancelled</div>
              <div className="text-xs opacity-90">
                Contact support if you have questions regarding your refund.
              </div>
            </div>
          </div>
        ) : (
          <div className="pt-2">
            <div className="grid grid-cols-1 sm:grid-cols-5 gap-4 sm:gap-2 relative">
              {ORDER_STEPS.map((step, idx) => {
                const completed = idx < currentStep || order.status === 'delivered';
                const active = idx === currentStep && order.status !== 'delivered';
                return (
                  <div
                    key={step.key}
                    className="relative flex sm:flex-col items-center sm:text-center gap-3 sm:gap-2"
                  >
                    {idx > 0 && (
                      <div
                        className={`hidden sm:block absolute top-4 -left-1/2 w-full h-1 -z-0 ${
                          idx <= currentStep ? 'bg-forest-700' : 'bg-millet-200'
                        }`}
                      />
                    )}
                    <div
                      className={`relative z-10 w-9 h-9 rounded-full flex items-center justify-center border-2 text-xs font-bold transition-all shrink-0 ${
                        completed
                          ? 'bg-forest-800 border-forest-800 text-white'
                          : active
                          ? 'bg-turmeric-500 border-turmeric-500 text-white ring-4 ring-turmeric-100'
                          : 'bg-millet-50 border-millet-300 text-forest-400'
                      }`}
                    >
                      {completed ? <Check className="w-4 h-4" /> : idx + 1}
                    </div>
                    <div className="min-w-0">
                      <div
                        className={`text-xs font-bold ${
                          completed || active ? 'text-forest-900' : 'text-forest-400'
                        }`}
                      >
                        {step.label}
                      </div>
                      <div className="text-[11px] text-forest-600">{step.desc}</div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Lower grid: Timeline + Details */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-6 bg-white rounded-3xl border border-millet-200 p-6 shadow-soft">
          <h2 className="font-display text-xl font-semibold text-forest-900 mb-5">
            Status Timeline Log
          </h2>
          <ol className="relative border-l-2 border-forest-100 ml-2.5 space-y-5">
            {[...(order.history || [])].reverse().map((h, i) => (
              <li key={h.id} className="ml-5 relative">
                <span
                  className={`absolute -left-[27px] top-1 w-3.5 h-3.5 rounded-full border-2 border-white ${
                    i === 0 ? 'bg-turmeric-500 ring-2 ring-turmeric-200' : 'bg-forest-600'
                  }`}
                />
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-bold text-forest-900">{h.title}</span>
                  <span className="text-[11px] text-forest-500 tabular-nums">
                    {formatDateTime(h.createdAt)}
                  </span>
                </div>
                {h.note && <p className="text-xs text-forest-700 mt-1">{h.note}</p>}
                <div className="text-[10px] text-forest-500 mt-0.5">Updated by {h.updatedBy}</div>
              </li>
            ))}
          </ol>
        </div>

        <div className="lg:col-span-6 space-y-6">
          <div className="bg-white rounded-3xl border border-millet-200 p-6 shadow-soft space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-xl font-semibold text-forest-900 flex items-center gap-2">
                <Receipt className="w-5 h-5 text-turmeric-500" />
                Order Receipt
              </h2>
              <PaymentStatusBadge
                status={order.paymentStatus}
                verificationStatus={order.payment?.verificationStatus}
              />
            </div>

            <div className="space-y-3">
              {order.items.map((item) => (
                <div key={item.id} className="flex items-center gap-3">
                  <img
                    src={item.imageUrl}
                    alt={item.drinkName}
                    className="w-12 h-12 rounded-xl object-cover shrink-0 bg-millet-100"
                  />
                  <div className="flex-1 min-w-0">
                    <div className="text-sm font-semibold text-forest-900 truncate">
                      {item.quantity}× {item.drinkName}
                    </div>
                    <div className="text-[11px] text-forest-600">
                      {item.sizeLabel} • {item.sweetness}
                    </div>
                  </div>
                  <div className="text-sm font-semibold text-forest-900 tabular-nums">
                    {formatINR(item.lineTotal)}
                  </div>
                </div>
              ))}
            </div>

            <div className="pt-3 border-t border-millet-200 space-y-1.5 text-xs">
              <div className="flex justify-between text-forest-700">
                <span>Subtotal</span>
                <span className="tabular-nums">{formatINR(order.subtotal)}</span>
              </div>
              <div className="flex justify-between text-forest-700">
                <span>GST (5%)</span>
                <span className="tabular-nums">{formatINR(order.gstAmount)}</span>
              </div>
              <div className="flex justify-between text-forest-700">
                <span>Delivery Fee</span>
                <span className="tabular-nums">
                  {order.deliveryFee === 0 ? 'FREE' : formatINR(order.deliveryFee)}
                </span>
              </div>
              <div className="pt-2 border-t border-millet-200 flex justify-between text-sm font-bold text-forest-900">
                <span>Total Amount</span>
                <span className="tabular-nums">{formatINR(order.totalAmount)}</span>
              </div>
            </div>

            {order.payment && (
              <div className="rounded-2xl bg-forest-50 border border-forest-100 p-3.5 text-xs space-y-1">
                <div className="font-bold text-forest-900">{order.payment.providerLabel}</div>
                <div className="flex justify-between text-forest-700">
                  <span>Ref / Transaction ID</span>
                  <span className="font-mono font-semibold">{order.payment.transactionRef}</span>
                </div>
                {order.payment.utrNumber && (
                  <div className="flex justify-between text-forest-700">
                    <span>UTR Number</span>
                    <span className="font-mono font-bold text-forest-900">
                      {order.payment.utrNumber}
                    </span>
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="bg-white rounded-3xl border border-millet-200 p-6 shadow-soft">
            <h3 className="font-display text-lg font-semibold text-forest-900 flex items-center gap-2 mb-2">
              <MapPin className="w-4 h-4 text-turmeric-500" />
              Delivery Address
            </h3>
            <div className="text-sm font-semibold text-forest-900">{order.delivery.name}</div>
            <div className="text-xs text-forest-700 mt-0.5 leading-relaxed">
              {order.delivery.address}, {order.delivery.city} – {order.delivery.pincode}
            </div>
            <div className="text-xs text-forest-600 mt-1">Phone: {order.delivery.phone}</div>
            {order.orderNotes && (
              <div className="mt-3 pt-3 border-t border-millet-100 text-xs text-forest-700 italic">
                Note: “{order.orderNotes}”
              </div>
            )}
          </div>
        </div>
      </div>

      {showPay && (
        <PaymentModal
          order={order}
          onClose={() => setShowPay(false)}
          onSuccess={(paidOrder) => {
            setShowPay(false);
            setOrder(paidOrder);
            showToast(`Payment submitted for ${paidOrder.orderNumber}!`);
          }}
        />
      )}
    </div>
  );
}
