import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Search,
  RefreshCw,
  IndianRupee,
  Package,
  ChefHat,
  Truck,
  CheckCircle2,
  ArrowRight,
  Eye,
  X,
  Sprout,
  Landmark,
  ShieldCheck,
  KeyRound,
  Send,
  Lock,
  Save,
  AlertCircle,
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { api } from '../lib/api';
import { formatDateTime, formatINR, NEXT_STATUS_MAP } from '../lib/constants';
import { useToast } from '../context/ToastContext';
import { OrderStatusBadge, PaymentStatusBadge } from '../components/StatusBadge';
import OtpSettingsPanel from '../components/OtpSettingsPanel';

const STATUS_TABS = [
  { key: 'all', label: 'All Orders' },
  { key: 'confirmed', label: 'Confirmed' },
  { key: 'preparing', label: 'Preparing' },
  { key: 'out_for_delivery', label: 'Out for Delivery' },
  { key: 'delivered', label: 'Delivered' },
  { key: 'pending_payment', label: 'Unpaid / Verify' },
  { key: 'cancelled', label: 'Cancelled' },
];

export default function AdminDashboard() {
  const [section, setSection] = useState('orders'); // orders | menu | bank | security
  const [stats, setStats] = useState(null);
  const [orders, setOrders] = useState([]);
  const [drinks, setDrinks] = useState([]);
  const [statusFilter, setStatusFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [selectedOrder, setSelectedOrder] = useState(null);
  const [statusNote, setStatusNote] = useState('');
  const [otpInput, setOtpInput] = useState('');
  const [otpChannel, setOtpChannel] = useState('auto');
  const [updatingId, setUpdatingId] = useState(null);

  // Bank & Payment Settings state
  const [bankForm, setBankForm] = useState({
    businessName: 'Paka Kale Wellness Drinks',
    upiId: '',
    bankName: '',
    accountHolder: '',
    accountNumber: '',
    ifscCode: '',
    branch: '',
    enableDirectUpi: true,
    enableBankTransfer: true,
    enableDemoGateway: true,
    instructions: '',
  });
  const [savingBank, setSavingBank] = useState(false);

  // Admin password change state
  const [pwdForm, setPwdForm] = useState({
    newEmail: '',
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
  });
  const [savingPwd, setSavingPwd] = useState(false);

  const { showToast } = useToast();

  const loadData = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      try {
        const [statsRes, ordersRes, drinksRes, settingsRes] = await Promise.all([
          api.adminGetStats(),
          api.adminGetOrders({ status: statusFilter, search }),
          api.adminGetDrinks(),
          api.adminGetPaymentSettings(),
        ]);
        setStats(statsRes);
        setOrders(ordersRes.orders || []);
        setDrinks(drinksRes.drinks || []);
        if (!silent && settingsRes.settings) {
          setBankForm({
            businessName: settingsRes.settings.businessName || 'Paka Kale Wellness Drinks',
            upiId: settingsRes.settings.upiId || '',
            bankName: settingsRes.settings.bankName || '',
            accountHolder: settingsRes.settings.accountHolder || '',
            accountNumber: settingsRes.settings.accountNumber || '',
            ifscCode: settingsRes.settings.ifscCode || '',
            branch: settingsRes.settings.branch || '',
            enableDirectUpi: settingsRes.settings.enableDirectUpi,
            enableBankTransfer: settingsRes.settings.enableBankTransfer,
            enableDemoGateway: settingsRes.settings.enableDemoGateway,
            instructions: settingsRes.settings.instructions || '',
          });
        }
      } catch (err) {
        if (!silent) showToast(err.message || 'Failed to load admin dashboard.', 'error');
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [statusFilter, search, showToast]
  );

  useEffect(() => {
    loadData();
    const timer = setInterval(() => loadData(true), 6000);
    return () => clearInterval(timer);
  }, [loadData]);

  const syncSelected = (updatedOrder) => {
    if (selectedOrder?.id === updatedOrder.id) {
      setSelectedOrder(updatedOrder);
    }
  };

  const handleUpdateStatus = async (order, nextStatus, note = '') => {
    if (nextStatus === 'delivered') {
      setSelectedOrder(order);
      setOtpInput('');
      showToast('Enter the customer’s 6-digit OTP to mark as Delivered.', 'info');
      return;
    }
    setUpdatingId(order.id);
    try {
      const res = await api.adminUpdateOrderStatus(order.id, { status: nextStatus, note });
      showToast(
        nextStatus === 'out_for_delivery'
          ? `Dispatched! Delivery OTP generated for ${res.order.orderNumber}.`
          : `Order ${res.order.orderNumber} updated to ${res.order.statusMeta.label}`
      );
      setStatusNote('');
      syncSelected(res.order);
      if (nextStatus === 'out_for_delivery') {
        setSelectedOrder(res.order);
      }
      await loadData(true);
    } catch (err) {
      showToast(err.message || 'Could not update status.', 'error');
    } finally {
      setUpdatingId(null);
    }
  };

  const handleGenerateOtp = async (orderId, channel = otpChannel) => {
    setUpdatingId(orderId);
    try {
      const res = await api.adminGenerateOtp(orderId, channel);
      const d = res.dispatch;
      if (d?.status === 'sent') {
        showToast(`Hidden OTP sent privately to ${d.maskedTo}!`);
      } else if (d?.status === 'failed') {
        showToast(`OTP generated, but sending failed. Check OTP Delivery settings.`, 'error');
      } else {
        showToast(
          `Hidden OTP generated (${d?.maskedTo}). Configure Email/WhatsApp/SMS in OTP Delivery tab to auto-send.`,
          'info'
        );
      }
      syncSelected(res.order);
      await loadData(true);
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setUpdatingId(null);
    }
  };

  const handleVerifyOtpAndDeliver = async (e) => {
    e.preventDefault();
    if (!selectedOrder) return;
    setUpdatingId(selectedOrder.id);
    try {
      const res = await api.adminVerifyDeliveryOtp(selectedOrder.id, {
        otp: otpInput.trim(),
        note: statusNote.trim(),
      });
      showToast(`OTP Verified! ${res.order.orderNumber} marked as Delivered.`);
      setSelectedOrder(res.order);
      setOtpInput('');
      setStatusNote('');
      await loadData(true);
    } catch (err) {
      showToast(err.message || 'Incorrect OTP.', 'error');
    } finally {
      setUpdatingId(null);
    }
  };

  const handleVerifyBankPayment = async (orderId, action) => {
    setUpdatingId(orderId);
    try {
      const res = await api.adminVerifyPayment(orderId, { action });
      showToast(
        action === 'approve'
          ? `Payment confirmed for ${res.order.orderNumber}!`
          : `Payment rejected for ${res.order.orderNumber}.`,
        action === 'approve' ? 'success' : 'info'
      );
      syncSelected(res.order);
      await loadData(true);
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setUpdatingId(null);
    }
  };

  const handleSaveBankSettings = async (e) => {
    e.preventDefault();
    setSavingBank(true);
    try {
      await api.adminUpdatePaymentSettings(bankForm);
      showToast('Bank account & UPI payout details saved! Checkout updated live.');
      loadData(true);
    } catch (err) {
      showToast(err.message || 'Could not save bank details.', 'error');
    } finally {
      setSavingBank(false);
    }
  };

  const handleChangePassword = async (e) => {
    e.preventDefault();
    if (pwdForm.newPassword !== pwdForm.confirmPassword) {
      showToast('New passwords do not match.', 'error');
      return;
    }
    setSavingPwd(true);
    try {
      await api.adminChangePassword({
        newEmail: pwdForm.newEmail,
        currentPassword: pwdForm.currentPassword,
        newPassword: pwdForm.newPassword,
      });
      showToast('Admin credentials updated successfully!');
      setPwdForm({ newEmail: '', currentPassword: '', newPassword: '', confirmPassword: '' });
    } catch (err) {
      showToast(err.message || 'Failed to update credentials.', 'error');
    } finally {
      setSavingPwd(false);
    }
  };

  const handleToggleStock = async (drink) => {
    try {
      await api.adminUpdateDrink(drink.id, { inStock: !drink.inStock });
      showToast(`${drink.name} marked ${!drink.inStock ? 'In Stock' : 'Sold Out'}`);
      loadData(true);
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handlePriceSave = async (drink, newPrice) => {
    try {
      await api.adminUpdateDrink(drink.id, { price: Number(newPrice) });
      showToast(`Updated ${drink.name} price to ${formatINR(newPrice)}`);
      loadData(true);
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const testUpiUri =
    bankForm.upiId && bankForm.upiId.includes('@')
      ? `upi://pay?pa=${encodeURIComponent(bankForm.upiId)}&pn=${encodeURIComponent(
          bankForm.businessName || 'Paka Kale'
        )}&cu=INR`
      : '';

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-7">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <span className="text-xs font-bold uppercase tracking-[0.2em] text-turmeric-600 inline-flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
            Protected Admin Portal
          </span>
          <h1 className="font-display text-3xl sm:text-4xl font-semibold text-forest-900 mt-1">
            Paka Kale Control Center
          </h1>
          <p className="text-sm text-forest-600 mt-1">
            Manage orders, verify bank payments, send delivery OTPs via WhatsApp/Gmail &amp; configure payouts.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex flex-wrap p-1 rounded-2xl sm:rounded-full bg-white border border-millet-300">
            {[
              { id: 'orders', label: 'Orders', icon: Package },
              { id: 'bank', label: 'Bank & UPI', icon: Landmark },
              { id: 'otp', label: 'OTP Delivery', icon: KeyRound },
              { id: 'menu', label: 'Menu', icon: Sprout },
              { id: 'security', label: 'Security', icon: Lock },
            ].map((tab) => {
              const Icon = tab.icon;
              return (
                <button
                  key={tab.id}
                  onClick={() => setSection(tab.id)}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold transition-all ${
                    section === tab.id ? 'bg-forest-800 text-millet-50' : 'text-forest-700 hover:bg-millet-50'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {tab.label}
                </button>
              );
            })}
          </div>
          <button
            onClick={() => loadData(false)}
            className="p-2.5 rounded-full bg-white border border-millet-300 text-forest-800 hover:bg-millet-50"
            title="Refresh data"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      {stats && (
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
          {[
            { label: 'Total Orders', val: stats.totalOrders, icon: Package, accent: 'bg-forest-50 text-forest-800' },
            { label: 'Paid Revenue', val: formatINR(stats.paidRevenue), icon: IndianRupee, accent: 'bg-emerald-50 text-emerald-800' },
            { label: 'Preparing Now', val: stats.statusCounts.preparing, icon: ChefHat, accent: 'bg-turmeric-50 text-turmeric-600' },
            { label: 'Out for Delivery', val: stats.statusCounts.out_for_delivery, icon: Truck, accent: 'bg-indigo-50 text-indigo-800' },
            { label: 'Delivered (OTP)', val: stats.statusCounts.delivered, icon: CheckCircle2, accent: 'bg-forest-50 text-forest-700' },
          ].map((k) => {
            const Icon = k.icon;
            return (
              <div key={k.label} className="bg-white rounded-3xl border border-millet-200 p-5 shadow-soft">
                <div className="flex items-center justify-between mb-3">
                  <span className="text-xs font-semibold text-forest-600">{k.label}</span>
                  <span className={`w-8 h-8 rounded-full flex items-center justify-center ${k.accent}`}>
                    <Icon className="w-4 h-4" />
                  </span>
                </div>
                <div className="font-display text-2xl sm:text-3xl font-bold text-forest-900 tabular-nums">
                  {k.val}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Bank setup reminder banner if not yet configured */}
      {section === 'orders' && !bankForm.upiId && !bankForm.accountNumber && (
        <div className="rounded-2xl bg-turmeric-50 border border-turmeric-400/40 px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-forest-900">
          <div className="flex items-center gap-2.5">
            <AlertCircle className="w-5 h-5 text-turmeric-600 shrink-0" />
            <span>
              <strong>Receive payments directly to your bank account:</strong> Add your UPI ID &amp;
              Bank Account details in the <strong>Bank &amp; UPI</strong> tab.
            </span>
          </div>
          <button
            onClick={() => setSection('bank')}
            className="px-4 py-2 rounded-full bg-turmeric-500 hover:bg-turmeric-600 text-white font-semibold whitespace-nowrap"
          >
            Add Bank Details →
          </button>
        </div>
      )}

      {/* Pending bank verification alert */}
      {stats?.pendingVerifications > 0 && section === 'orders' && (
        <div className="rounded-2xl bg-sky-50 border border-sky-200 px-5 py-3.5 text-xs text-sky-900 font-semibold flex items-center gap-2">
          <Landmark className="w-4 h-4 text-sky-700" />
          {stats.pendingVerifications} direct UPI / Bank Transfer payment(s) awaiting your bank
          account verification below.
        </div>
      )}

      {/* SECTION: ORDERS */}
      {section === 'orders' && (
        <div className="bg-white rounded-3xl border border-millet-200 shadow-soft overflow-hidden">
          <div className="p-5 border-b border-millet-200 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="flex flex-wrap gap-1.5">
              {STATUS_TABS.map((tab) => {
                const count =
                  tab.key === 'all' ? stats?.totalOrders : stats?.statusCounts?.[tab.key];
                const active = statusFilter === tab.key;
                return (
                  <button
                    key={tab.key}
                    onClick={() => setStatusFilter(tab.key)}
                    className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition-all ${
                      active
                        ? 'bg-forest-800 text-millet-50 border-forest-800'
                        : 'bg-millet-50 text-forest-800 border-millet-200 hover:border-forest-500'
                    }`}
                  >
                    {tab.label}
                    {count !== undefined && (
                      <span className="ml-1.5 opacity-80 tabular-nums">({count})</span>
                    )}
                  </button>
                );
              })}
            </div>

            <div className="relative w-full lg:w-72">
              <Search className="w-4 h-4 text-forest-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search order #, customer, phone…"
                className="w-full pl-9 pr-4 py-2 rounded-full bg-millet-50 border border-millet-300 text-xs focus:outline-none focus:ring-2 focus:ring-forest-600"
              />
            </div>
          </div>

          <div className="overflow-x-auto">
            {loading ? (
              <div className="p-12 text-center text-sm text-forest-600">Loading orders…</div>
            ) : orders.length === 0 ? (
              <div className="p-12 text-center text-sm text-forest-600">
                No orders match the selected filter.
              </div>
            ) : (
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-millet-50 text-[11px] uppercase tracking-wider text-forest-600 border-b border-millet-200">
                    <th className="py-3.5 px-5 font-bold">Order</th>
                    <th className="py-3.5 px-4 font-bold">Customer &amp; Slot</th>
                    <th className="py-3.5 px-4 font-bold">Drinks</th>
                    <th className="py-3.5 px-4 font-bold">Payment &amp; UTR</th>
                    <th className="py-3.5 px-4 font-bold">Status &amp; OTP</th>
                    <th className="py-3.5 px-5 font-bold text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-millet-100 text-sm">
                  {orders.map((order) => {
                    const nextAction = NEXT_STATUS_MAP[order.status];
                    const needsBankVerify =
                      order.payment?.verificationStatus === 'pending_verification' &&
                      order.paymentStatus !== 'paid';

                    return (
                      <tr key={order.id} className="hover:bg-millet-50/60 transition-colors">
                        <td className="py-4 px-5 align-top">
                          <div className="font-mono font-bold text-forest-900 text-xs">
                            {order.orderNumber}
                          </div>
                          <div className="text-[11px] text-forest-500 mt-0.5">
                            {formatDateTime(order.createdAt)}
                          </div>
                        </td>

                        <td className="py-4 px-4 align-top">
                          <div className="font-semibold text-forest-900 text-xs">
                            {order.delivery.name}
                          </div>
                          <div className="text-[11px] text-forest-600">{order.delivery.phone}</div>
                          <div className="text-[11px] text-turmeric-600 font-medium mt-0.5">
                            {order.delivery.slot}
                          </div>
                        </td>

                        <td className="py-4 px-4 align-top max-w-xs">
                          <div className="text-xs text-forest-800 space-y-0.5">
                            {order.items.map((it) => (
                              <div key={it.id} className="truncate">
                                <strong>{it.quantity}×</strong> {it.drinkName}{' '}
                                <span className="text-forest-500">({it.sizeLabel})</span>
                              </div>
                            ))}
                          </div>
                        </td>

                        <td className="py-4 px-4 align-top">
                          <div className="font-bold text-forest-900 text-xs tabular-nums">
                            {formatINR(order.totalAmount)}
                          </div>
                          <div className="mt-1">
                            <PaymentStatusBadge
                              status={order.paymentStatus}
                              verificationStatus={order.payment?.verificationStatus}
                            />
                          </div>
                          {order.payment?.utrNumber && (
                            <div className="text-[10px] font-mono text-forest-700 mt-1">
                              UTR: {order.payment.utrNumber}
                            </div>
                          )}
                          {needsBankVerify && (
                            <div className="flex gap-1.5 mt-2">
                              <button
                                disabled={updatingId === order.id}
                                onClick={() => handleVerifyBankPayment(order.id, 'approve')}
                                className="px-2 py-1 rounded-md bg-emerald-700 hover:bg-emerald-800 text-white text-[10px] font-semibold"
                              >
                                Confirm
                              </button>
                              <button
                                disabled={updatingId === order.id}
                                onClick={() => handleVerifyBankPayment(order.id, 'reject')}
                                className="px-2 py-1 rounded-md bg-rose-100 hover:bg-rose-200 text-rose-800 text-[10px] font-semibold"
                              >
                                Reject
                              </button>
                            </div>
                          )}
                        </td>

                        <td className="py-4 px-4 align-top">
                          <OrderStatusBadge status={order.status} />
                          {order.hasDeliveryOtp && order.status !== 'delivered' && (
                            <div className="mt-1.5 inline-flex items-center gap-1 text-[10px] font-bold text-turmeric-600 bg-turmeric-50 px-2 py-0.5 rounded-full border border-turmeric-100">
                              <KeyRound className="w-3 h-3" />
                              {order.deliveryOtpStatus === 'sent' ? 'OTP Sent (Hidden)' : 'OTP Ready (Hidden)'}
                            </div>
                          )}
                          <div className="mt-2">
                            <select
                              value={order.status}
                              disabled={updatingId === order.id}
                              onChange={(e) => handleUpdateStatus(order, e.target.value)}
                              className="text-[11px] font-medium px-2 py-1 rounded-lg border border-millet-300 bg-white focus:outline-none focus:ring-1 focus:ring-forest-600"
                            >
                              <option value="pending_payment">Payment Pending</option>
                              <option value="confirmed">Confirmed</option>
                              <option value="preparing">Preparing</option>
                              <option value="out_for_delivery">Out for Delivery</option>
                              <option value="delivered">Delivered (Needs OTP)</option>
                              <option value="cancelled">Cancelled</option>
                            </select>
                          </div>
                        </td>

                        <td className="py-4 px-5 align-top text-right">
                          <div className="flex flex-col sm:flex-row items-end sm:items-center justify-end gap-2">
                            {nextAction && order.paymentStatus === 'paid' && (
                              <button
                                disabled={updatingId === order.id}
                                onClick={() => handleUpdateStatus(order, nextAction.status)}
                                className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-[11px] font-semibold whitespace-nowrap transition-colors ${
                                  nextAction.status === 'delivered'
                                    ? 'bg-turmeric-500 hover:bg-turmeric-600 text-white'
                                    : 'bg-forest-800 hover:bg-forest-700 text-millet-50'
                                }`}
                              >
                                {nextAction.status === 'delivered' ? 'Verify OTP' : nextAction.label}
                                <ArrowRight className="w-3 h-3" />
                              </button>
                            )}
                            <button
                              onClick={() => {
                                setSelectedOrder(order);
                                setOtpInput('');
                              }}
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-millet-100 hover:bg-millet-200 text-forest-800 text-[11px] font-semibold"
                            >
                              <Eye className="w-3 h-3" />
                              Manage
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}

      {/* SECTION: BANK & UPI SETTINGS */}
      {section === 'bank' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form
            onSubmit={handleSaveBankSettings}
            className="lg:col-span-7 bg-white rounded-3xl border border-millet-200 p-6 sm:p-8 shadow-soft space-y-5"
          >
            <div>
              <h2 className="font-display text-2xl font-semibold text-forest-900 flex items-center gap-2">
                <Landmark className="w-5 h-5 text-turmeric-500" />
                Direct-to-Bank Account &amp; UPI Setup
              </h2>
              <p className="text-xs text-forest-600 mt-1">
                Payments made via UPI QR or Bank Transfer go <strong>directly</strong> into the bank
                account linked below — with zero middleman fees.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-forest-800 mb-1">
                  Business / Store Display Name
                </label>
                <input
                  type="text"
                  required
                  value={bankForm.businessName}
                  onChange={(e) => setBankForm({ ...bankForm, businessName: e.target.value })}
                  className="w-full px-4 py-2.5 rounded-xl border border-millet-300 text-sm focus:outline-none focus:ring-2 focus:ring-forest-600"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-forest-800 mb-1">
                  Bank-Linked UPI ID (for instant QR payments)
                </label>
                <input
                  type="text"
                  value={bankForm.upiId}
                  onChange={(e) => setBankForm({ ...bankForm, upiId: e.target.value })}
                  placeholder="e.g. pakakaledrinks@okaxis or 9845011001@ybl"
                  className="w-full px-4 py-2.5 rounded-xl border border-millet-300 font-mono text-sm focus:outline-none focus:ring-2 focus:ring-forest-600"
                />
                <p className="text-[11px] text-forest-500 mt-1">
                  Customers will see a live scannable GPay / PhonePe / Paytm QR code that pays your
                  exact linked bank account.
                </p>
              </div>

              <div>
                <label className="block text-xs font-semibold text-forest-800 mb-1">
                  Account Holder Name
                </label>
                <input
                  type="text"
                  value={bankForm.accountHolder}
                  onChange={(e) => setBankForm({ ...bankForm, accountHolder: e.target.value })}
                  placeholder="As per bank passbook"
                  className="w-full px-4 py-2.5 rounded-xl border border-millet-300 text-sm focus:outline-none focus:ring-2 focus:ring-forest-600"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-forest-800 mb-1">Bank Name</label>
                <input
                  type="text"
                  value={bankForm.bankName}
                  onChange={(e) => setBankForm({ ...bankForm, bankName: e.target.value })}
                  placeholder="e.g. HDFC Bank / SBI / Canara"
                  className="w-full px-4 py-2.5 rounded-xl border border-millet-300 text-sm focus:outline-none focus:ring-2 focus:ring-forest-600"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-forest-800 mb-1">
                  Account Number
                </label>
                <input
                  type="text"
                  value={bankForm.accountNumber}
                  onChange={(e) => setBankForm({ ...bankForm, accountNumber: e.target.value })}
                  placeholder="e.g. 50200012345678"
                  className="w-full px-4 py-2.5 rounded-xl border border-millet-300 font-mono text-sm focus:outline-none focus:ring-2 focus:ring-forest-600"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-forest-800 mb-1">IFSC Code</label>
                <input
                  type="text"
                  value={bankForm.ifscCode}
                  onChange={(e) =>
                    setBankForm({ ...bankForm, ifscCode: e.target.value.toUpperCase() })
                  }
                  placeholder="e.g. HDFC0001234"
                  className="w-full px-4 py-2.5 rounded-xl border border-millet-300 font-mono text-sm focus:outline-none focus:ring-2 focus:ring-forest-600"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-forest-800 mb-1">
                  Branch Name (optional)
                </label>
                <input
                  type="text"
                  value={bankForm.branch}
                  onChange={(e) => setBankForm({ ...bankForm, branch: e.target.value })}
                  placeholder="e.g. Indiranagar 100ft Road, Bengaluru"
                  className="w-full px-4 py-2.5 rounded-xl border border-millet-300 text-sm focus:outline-none focus:ring-2 focus:ring-forest-600"
                />
              </div>
            </div>

            {/* Method toggles */}
            <div className="pt-3 border-t border-millet-200 space-y-2.5 text-xs">
              <div className="font-bold text-forest-900 uppercase tracking-wider text-[11px]">
                Checkout Payment Methods
              </div>
              {[
                { key: 'enableDirectUpi', label: 'Enable Direct UPI QR (pays directly to your bank)' },
                { key: 'enableBankTransfer', label: 'Enable Direct Bank Transfer (IMPS / NEFT / RTGS)' },
                { key: 'enableDemoGateway', label: 'Show Demo Card option (disable when going live)' },
              ].map((t) => (
                <label key={t.key} className="flex items-center gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(bankForm[t.key])}
                    onChange={(e) => setBankForm({ ...bankForm, [t.key]: e.target.checked })}
                    className="w-4 h-4 rounded accent-forest-800"
                  />
                  <span className="text-forest-800 font-medium">{t.label}</span>
                </label>
              ))}
            </div>

            <button
              type="submit"
              disabled={savingBank}
              className="inline-flex items-center gap-2 px-6 py-3 rounded-full bg-forest-800 hover:bg-forest-700 text-millet-50 text-sm font-semibold shadow-soft"
            >
              <Save className="w-4 h-4" />
              {savingBank ? 'Saving…' : 'Save Bank & UPI Details'}
            </button>
          </form>

          {/* Live QR preview + Automated gateway guide */}
          <div className="lg:col-span-5 space-y-6">
            <div className="bg-white rounded-3xl border border-millet-200 p-6 shadow-soft text-center space-y-3">
              <div className="text-xs font-bold uppercase tracking-wider text-turmeric-600">
                Live Customer QR Preview
              </div>
              {testUpiUri ? (
                <>
                  <div className="inline-block p-3 bg-white rounded-2xl border border-millet-300 shadow-sm">
                    <QRCodeSVG value={testUpiUri} size={150} level="M" />
                  </div>
                  <div className="text-sm font-bold text-forest-900">{bankForm.businessName}</div>
                  <div className="text-xs font-mono text-forest-700">{bankForm.upiId}</div>
                </>
              ) : (
                <div className="py-8 text-xs text-forest-500">
                  Enter your bank-linked UPI ID on the left to preview your scannable QR code.
                </div>
              )}
            </div>

            <div className="bg-forest-900 text-millet-50 rounded-3xl p-6 space-y-3 text-xs leading-relaxed">
              <div className="text-turmeric-400 font-bold uppercase tracking-wider text-[11px]">
                Want Automatic Card / UPI Verification?
              </div>
              <p className="text-forest-100">
                Direct UPI QR &amp; IMPS work right away with <strong>0% fees</strong> (you click
                &ldquo;Confirm&rdquo; after checking your bank SMS/app).
              </p>
              <p className="text-forest-100">
                For <strong>100% automatic</strong> bank settlement on Cards, Net Banking, and UPI:
              </p>
              <ol className="list-decimal list-inside space-y-1.5 text-forest-100">
                <li>Create a merchant account on <strong>Razorpay</strong>, <strong>Cashfree</strong>, or <strong>PhonePe Business</strong>.</li>
                <li>Link your business bank account + IFSC + PAN/GST in their KYC dashboard.</li>
                <li>Add your live API Key &amp; Secret to server environment variables — payouts settle directly into your bank account automatically.</li>
              </ol>
            </div>
          </div>
        </div>
      )}

      {/* SECTION: AUTO OTP DELIVERY SETTINGS */}
      {section === 'otp' && <OtpSettingsPanel />}

      {/* SECTION: MENU */}
      {section === 'menu' && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {drinks.map((drink) => (
            <div
              key={drink.id}
              className="bg-white rounded-3xl border border-millet-200 p-4 shadow-soft flex gap-4 items-center"
            >
              <img
                src={drink.imageUrl}
                alt={drink.name}
                className="w-20 h-20 rounded-2xl object-cover shrink-0 bg-millet-100"
              />
              <div className="flex-1 min-w-0 space-y-2">
                <div>
                  <div className="text-[10px] font-bold uppercase text-turmeric-600 flex items-center gap-1">
                    <Sprout className="w-3 h-3" />
                    {drink.milletType}
                  </div>
                  <div className="font-display font-semibold text-forest-900 truncate">
                    {drink.name}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <div className="flex items-center border border-millet-300 rounded-lg overflow-hidden bg-millet-50">
                    <span className="px-2 text-xs text-forest-600">₹</span>
                    <input
                      type="number"
                      defaultValue={drink.price}
                      onBlur={(e) => {
                        const val = Number(e.target.value);
                        if (val >= 20 && val !== drink.price) handlePriceSave(drink, val);
                      }}
                      className="w-14 py-1 text-xs font-bold bg-transparent focus:outline-none tabular-nums"
                    />
                  </div>
                  <button
                    onClick={() => handleToggleStock(drink)}
                    className={`px-3 py-1 rounded-full text-[11px] font-semibold border ${
                      drink.inStock
                        ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                        : 'bg-rose-50 text-rose-700 border-rose-200'
                    }`}
                  >
                    {drink.inStock ? 'In Stock' : 'Sold Out'}
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* SECTION: SECURITY */}
      {section === 'security' && (
        <div className="max-w-xl bg-white rounded-3xl border border-millet-200 p-6 sm:p-8 shadow-soft space-y-5">
          <div>
            <h2 className="font-display text-2xl font-semibold text-forest-900 flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-turmeric-500" />
              Admin Credentials &amp; Security
            </h2>
            <p className="text-xs text-forest-600 mt-1">
              Update your private administrator login email &amp; password. Changing credentials
              automatically signs out all other admin sessions.
            </p>
          </div>

          <form onSubmit={handleChangePassword} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-forest-800 mb-1">
                New Admin Email (optional)
              </label>
              <input
                type="email"
                value={pwdForm.newEmail}
                onChange={(e) => setPwdForm({ ...pwdForm, newEmail: e.target.value })}
                placeholder="Leave blank to keep current email"
                className="w-full px-4 py-2.5 rounded-xl border border-millet-300 text-sm focus:outline-none focus:ring-2 focus:ring-forest-600"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-forest-800 mb-1">
                Current Password
              </label>
              <input
                type="password"
                required
                value={pwdForm.currentPassword}
                onChange={(e) => setPwdForm({ ...pwdForm, currentPassword: e.target.value })}
                className="w-full px-4 py-2.5 rounded-xl border border-millet-300 text-sm focus:outline-none focus:ring-2 focus:ring-forest-600"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-forest-800 mb-1">
                  New Password (8+ chars)
                </label>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={pwdForm.newPassword}
                  onChange={(e) => setPwdForm({ ...pwdForm, newPassword: e.target.value })}
                  className="w-full px-4 py-2.5 rounded-xl border border-millet-300 text-sm focus:outline-none focus:ring-2 focus:ring-forest-600"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-forest-800 mb-1">
                  Confirm New Password
                </label>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={pwdForm.confirmPassword}
                  onChange={(e) => setPwdForm({ ...pwdForm, confirmPassword: e.target.value })}
                  className="w-full px-4 py-2.5 rounded-xl border border-millet-300 text-sm focus:outline-none focus:ring-2 focus:ring-forest-600"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={savingPwd}
              className="inline-flex items-center gap-2 px-6 py-3 rounded-full bg-forest-900 hover:bg-forest-800 text-millet-50 text-sm font-semibold"
            >
              <Lock className="w-4 h-4" />
              {savingPwd ? 'Updating…' : 'Update Admin Password'}
            </button>
          </form>
        </div>
      )}

      {/* Order Detail, OTP Generation, WhatsApp/Gmail Share & Verification Modal */}
      {selectedOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="absolute inset-0 bg-forest-900/55 backdrop-blur-sm"
            onClick={() => setSelectedOrder(null)}
          />
          <div className="relative bg-white rounded-3xl max-w-2xl w-full max-h-[92vh] overflow-y-auto shadow-2xl border border-millet-200 p-6 sm:p-7 space-y-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="font-mono text-lg font-bold text-forest-900">
                  {selectedOrder.orderNumber}
                </div>
                <div className="text-xs text-forest-600 mt-0.5">
                  {selectedOrder.delivery.name} • {selectedOrder.delivery.phone}
                  {selectedOrder.customer?.email && ` • ${selectedOrder.customer.email}`}
                </div>
              </div>
              <button
                onClick={() => setSelectedOrder(null)}
                className="p-2 rounded-full hover:bg-millet-100 text-forest-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <OrderStatusBadge status={selectedOrder.status} />
              <PaymentStatusBadge
                status={selectedOrder.paymentStatus}
                verificationStatus={selectedOrder.payment?.verificationStatus}
              />
              {selectedOrder.payment?.utrNumber && (
                <span className="text-[11px] font-mono px-2.5 py-0.5 rounded-full bg-millet-100 text-forest-900 font-bold">
                  UTR: {selectedOrder.payment.utrNumber}
                </span>
              )}
            </div>

            {/* Bank Verification block inside modal */}
            {selectedOrder.payment?.verificationStatus === 'pending_verification' &&
              selectedOrder.paymentStatus !== 'paid' && (
                <div className="rounded-2xl bg-sky-50 border border-sky-200 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="text-xs text-sky-900">
                    <div className="font-bold">Verify Bank / UPI Payment Receipt</div>
                    <div>
                      Check your bank app for <strong>{formatINR(selectedOrder.totalAmount)}</strong>{' '}
                      with UTR <strong className="font-mono">{selectedOrder.payment.utrNumber}</strong>.
                    </div>
                  </div>
                  <div className="flex gap-2 shrink-0">
                    <button
                      onClick={() => handleVerifyBankPayment(selectedOrder.id, 'approve')}
                      className="px-3.5 py-2 rounded-full bg-emerald-700 text-white text-xs font-semibold hover:bg-emerald-800"
                    >
                      Confirm Received
                    </button>
                    <button
                      onClick={() => handleVerifyBankPayment(selectedOrder.id, 'reject')}
                      className="px-3.5 py-2 rounded-full bg-rose-100 text-rose-800 text-xs font-semibold hover:bg-rose-200"
                    >
                      Reject
                    </button>
                  </div>
                </div>
              )}

            {/* HIDDEN DELIVERY OTP PANEL (Admin can NEVER view the OTP!) */}
            {selectedOrder.status !== 'cancelled' && (
              <div className="rounded-2xl border-2 border-turmeric-400/50 bg-turmeric-50/70 p-5 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <div className="text-xs font-bold uppercase tracking-wider text-turmeric-600 flex items-center gap-1.5">
                      <KeyRound className="w-4 h-4" />
                      Hidden Delivery OTP Verification
                    </div>
                    <p className="text-[11px] text-forest-700 mt-0.5">
                      {selectedOrder.status === 'delivered'
                        ? 'Order delivery verified securely using the customer’s hidden OTP.'
                        : 'OTP is encrypted and hidden from admins. Send it automatically to the customer’s Email, WhatsApp, or SMS, then enter the code they read back.'}
                    </p>
                  </div>
                </div>

                {selectedOrder.status !== 'delivered' && (
                  <>
                    <div className="bg-white rounded-2xl p-3.5 border border-millet-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="text-xs space-y-0.5">
                        <div className="font-bold text-forest-900 flex items-center gap-2">
                          <span className="font-mono tracking-[0.25em] text-base">••••••</span>
                          {selectedOrder.hasDeliveryOtp ? (
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200">
                              {selectedOrder.deliveryOtpStatus === 'sent' ? 'Sent Privately' : 'Generated (Hidden)'}
                            </span>
                          ) : (
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-millet-100 text-forest-700">
                              Not Sent Yet
                            </span>
                          )}
                        </div>
                        {selectedOrder.deliveryOtpSentTo && (
                          <div className="text-[11px] text-forest-600">
                            Destination: <strong>{selectedOrder.deliveryOtpSentTo}</strong>
                            {selectedOrder.deliveryOtpAttempts > 0 && (
                              <span className="text-rose-700 font-semibold">
                                {' '}
                                • {selectedOrder.deliveryOtpAttempts}/5 failed attempts
                              </span>
                            )}
                          </div>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <select
                          value={otpChannel}
                          onChange={(e) => setOtpChannel(e.target.value)}
                          className="text-[11px] font-semibold px-2.5 py-2 rounded-full border border-millet-300 bg-millet-50"
                        >
                          <option value="auto">Auto Channel</option>
                          <option value="email">Email</option>
                          <option value="whatsapp">WhatsApp</option>
                          <option value="sms">Normal SMS</option>
                          <option value="all">All Channels</option>
                        </select>
                        <button
                          type="button"
                          disabled={updatingId === selectedOrder.id}
                          onClick={() => handleGenerateOtp(selectedOrder.id, otpChannel)}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-forest-800 hover:bg-forest-700 text-millet-50 text-xs font-semibold whitespace-nowrap"
                        >
                          <Send className="w-3.5 h-3.5" />
                          {selectedOrder.hasDeliveryOtp ? 'Resend Hidden OTP' : 'Auto-Send OTP'}
                        </button>
                      </div>
                    </div>

                    {selectedOrder.hasDeliveryOtp && (
                      <form
                        onSubmit={handleVerifyOtpAndDeliver}
                        className="flex flex-col sm:flex-row gap-2.5 pt-1"
                      >
                        <input
                          type="text"
                          required
                          maxLength={6}
                          pattern="\d{6}"
                          value={otpInput}
                          onChange={(e) => setOtpInput(e.target.value.replace(/\D/g, '').slice(0, 6))}
                          placeholder="Ask customer & enter 6-digit OTP"
                          className="flex-1 px-4 py-2.5 rounded-xl bg-white border border-forest-300 font-mono text-sm tracking-widest focus:outline-none focus:ring-2 focus:ring-forest-700"
                        />
                        <button
                          type="submit"
                          disabled={updatingId === selectedOrder.id || otpInput.length !== 6}
                          className="px-5 py-2.5 rounded-xl bg-forest-800 hover:bg-forest-700 disabled:bg-stone-300 text-millet-50 text-xs font-semibold whitespace-nowrap inline-flex items-center justify-center gap-1.5"
                        >
                          <CheckCircle2 className="w-4 h-4" />
                          Verify OTP &amp; Mark Delivered
                        </button>
                      </form>
                    )}
                  </>
                )}

                {selectedOrder.status === 'delivered' && selectedOrder.deliveryOtpVerifiedAt && (
                  <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 px-3 py-1.5 rounded-full">
                    <ShieldCheck className="w-4 h-4" />
                    Hidden OTP verified at {formatDateTime(selectedOrder.deliveryOtpVerifiedAt)}
                  </div>
                )}
              </div>
            )}

            {/* Status progression note */}
            {selectedOrder.status !== 'delivered' && selectedOrder.status !== 'cancelled' && (
              <div className="rounded-2xl border border-forest-200 bg-forest-50/70 p-4 space-y-3">
                <div className="text-xs font-bold uppercase tracking-wider text-forest-900">
                  Update Kitchen / Dispatch Status
                </div>
                <input
                  type="text"
                  value={statusNote}
                  onChange={(e) => setStatusNote(e.target.value)}
                  placeholder="Optional live note for customer (e.g., Rider Ramesh picked up order)"
                  className="w-full px-3.5 py-2 rounded-xl bg-white border border-forest-200 text-xs focus:outline-none focus:ring-2 focus:ring-forest-600"
                />
                <div className="flex flex-wrap gap-2">
                  {['confirmed', 'preparing', 'out_for_delivery', 'cancelled'].map((st) => (
                    <button
                      key={st}
                      disabled={updatingId === selectedOrder.id}
                      onClick={() => handleUpdateStatus(selectedOrder, st, statusNote)}
                      className={`px-3 py-1.5 rounded-full text-[11px] font-semibold border ${
                        selectedOrder.status === st
                          ? 'bg-forest-800 text-millet-50 border-forest-800'
                          : 'bg-white text-forest-800 border-millet-300 hover:border-forest-600'
                      }`}
                    >
                      {st.replace(/_/g, ' ')}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Items */}
            <div className="space-y-2">
              {selectedOrder.items.map((it) => (
                <div
                  key={it.id}
                  className="flex items-center justify-between text-xs py-1.5 border-b border-millet-100"
                >
                  <div>
                    <span className="font-semibold text-forest-900">
                      {it.quantity}× {it.drinkName}
                    </span>{' '}
                    <span className="text-forest-500">
                      ({it.sizeLabel} • {it.sweetness})
                    </span>
                  </div>
                  <span className="font-semibold tabular-nums">{formatINR(it.lineTotal)}</span>
                </div>
              ))}
              <div className="flex justify-between text-sm font-bold text-forest-900 pt-1">
                <span>Total</span>
                <span className="tabular-nums">{formatINR(selectedOrder.totalAmount)}</span>
              </div>
            </div>

            <div className="flex justify-end">
              <Link
                to={`/orders/${selectedOrder.id}`}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-millet-100 text-forest-900 text-xs font-semibold hover:bg-millet-200"
              >
                Open Customer Tracking View
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
