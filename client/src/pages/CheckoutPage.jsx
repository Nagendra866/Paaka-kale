import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { MapPin, Clock, Lock, ArrowLeft, ShoppingBag, Loader2, ShieldCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { useToast } from '../context/ToastContext';
import { formatINR } from '../lib/constants';
import { api } from '../lib/api';
import PaymentModal from '../components/PaymentModal';

const SLOTS = [
  { id: 'Express (35–45 mins)', sub: 'Chilled eco-rider ASAP' },
  { id: 'Morning (7–9 AM)', sub: 'Fresh overnight batch' },
  { id: 'Midday (12–2 PM)', sub: 'Lunchtime refresher' },
  { id: 'Evening (5–7 PM)', sub: 'Post-work wellness' },
];

export default function CheckoutPage() {
  const { user } = useAuth();
  const { items, totals, clearCart } = useCart();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [name, setName] = useState(user?.name || '');
  const [phone, setPhone] = useState(user?.phone || '+91 98801 44210');
  const [address, setAddress] = useState('42, 3rd Cross, Indiranagar 2nd Stage');
  const [city, setCity] = useState('Bengaluru');
  const [pincode, setPincode] = useState('560038');
  const [slot, setSlot] = useState(SLOTS[0].id);
  const [orderNotes, setOrderNotes] = useState('');

  const [creating, setCreating] = useState(false);
  const [error, setError] = useState('');
  const [pendingOrder, setPendingOrder] = useState(null);

  if (items.length === 0 && !pendingOrder) {
    return (
      <div className="max-w-xl mx-auto px-4 py-20 text-center">
        <div className="w-16 h-16 mx-auto rounded-full bg-millet-200 flex items-center justify-center mb-4">
          <ShoppingBag className="w-7 h-7 text-forest-700" />
        </div>
        <h1 className="font-display text-2xl font-semibold text-forest-900">Your basket is empty</h1>
        <p className="text-sm text-forest-600 mt-1">
          Add some healthy Siridhanya drinks before checking out.
        </p>
        <Link
          to="/"
          className="inline-flex mt-6 px-6 py-3 rounded-full bg-forest-800 text-millet-50 text-sm font-semibold hover:bg-forest-700"
        >
          Browse Drinks Menu
        </Link>
      </div>
    );
  }

  const handlePlaceOrder = async (e) => {
    e.preventDefault();
    setError('');
    setCreating(true);
    try {
      const payload = {
        items: items.map((i) => ({
          drinkId: i.drinkId,
          sizeLabel: i.sizeLabel,
          sweetness: i.sweetness,
          quantity: i.quantity,
        })),
        delivery: { name, phone, address, city, pincode, slot },
        orderNotes,
      };
      const data = await api.createOrder(payload);
      setPendingOrder(data.order);
      clearCart();
    } catch (err) {
      setError(err.message || 'Could not place order.');
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
      <Link
        to="/"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-forest-700 hover:text-forest-900 mb-6"
      >
        <ArrowLeft className="w-4 h-4" />
        Back to Drinks Menu
      </Link>

      <div className="mb-8">
        <span className="text-xs font-bold uppercase tracking-[0.2em] text-turmeric-600">
          Step 1 of 2 • Delivery &amp; Payment
        </span>
        <h1 className="font-display text-3xl font-semibold text-forest-900 mt-1">
          Complete Your Order
        </h1>
      </div>

      <form onSubmit={handlePlaceOrder} className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Left: Delivery Details */}
        <div className="lg:col-span-7 space-y-6">
          <div className="bg-white rounded-3xl border border-millet-200 p-6 shadow-soft space-y-4">
            <h2 className="font-display text-xl font-semibold text-forest-900 flex items-center gap-2">
              <MapPin className="w-5 h-5 text-turmeric-500" />
              Delivery Details
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-forest-800 mb-1">
                  Recipient Name
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full px-4 py-2.5 rounded-xl border border-millet-300 text-sm focus:outline-none focus:ring-2 focus:ring-forest-600"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-forest-800 mb-1">
                  Mobile Number
                </label>
                <input
                  type="tel"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="w-full px-4 py-2.5 rounded-xl border border-millet-300 text-sm focus:outline-none focus:ring-2 focus:ring-forest-600"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-forest-800 mb-1">
                Street Address &amp; Landmark
              </label>
              <textarea
                rows={2}
                required
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                className="w-full px-4 py-2.5 rounded-xl border border-millet-300 text-sm focus:outline-none focus:ring-2 focus:ring-forest-600"
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-forest-800 mb-1">City</label>
                <input
                  type="text"
                  required
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  className="w-full px-4 py-2.5 rounded-xl border border-millet-300 text-sm focus:outline-none focus:ring-2 focus:ring-forest-600"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-forest-800 mb-1">Pincode</label>
                <input
                  type="text"
                  required
                  maxLength={6}
                  pattern="\d{6}"
                  value={pincode}
                  onChange={(e) => setPincode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  className="w-full px-4 py-2.5 rounded-xl border border-millet-300 font-mono text-sm focus:outline-none focus:ring-2 focus:ring-forest-600"
                />
              </div>
            </div>
          </div>

          {/* Delivery Slot */}
          <div className="bg-white rounded-3xl border border-millet-200 p-6 shadow-soft space-y-4">
            <h2 className="font-display text-xl font-semibold text-forest-900 flex items-center gap-2">
              <Clock className="w-5 h-5 text-turmeric-500" />
              Preferred Delivery Slot
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {SLOTS.map((s) => {
                const active = slot === s.id;
                return (
                  <button
                    type="button"
                    key={s.id}
                    onClick={() => setSlot(s.id)}
                    className={`p-3.5 rounded-2xl border text-left transition-all ${
                      active
                        ? 'bg-forest-800 text-millet-50 border-forest-800 shadow-sm'
                        : 'bg-millet-50 text-forest-900 border-millet-200 hover:border-forest-500'
                    }`}
                  >
                    <div className="text-sm font-semibold">{s.id}</div>
                    <div
                      className={`text-[11px] mt-0.5 ${
                        active ? 'text-forest-100' : 'text-forest-600'
                      }`}
                    >
                      {s.sub}
                    </div>
                  </button>
                );
              })}
            </div>

            <div>
              <label className="block text-xs font-semibold text-forest-800 mb-1">
                Kitchen / Delivery Note (optional)
              </label>
              <input
                type="text"
                value={orderNotes}
                onChange={(e) => setOrderNotes(e.target.value)}
                placeholder="e.g., Less salt, extra chilled, leave with security…"
                className="w-full px-4 py-2.5 rounded-xl border border-millet-300 text-sm focus:outline-none focus:ring-2 focus:ring-forest-600"
              />
            </div>
          </div>
        </div>

        {/* Right: Order Summary */}
        <div className="lg:col-span-5">
          <div className="bg-white rounded-3xl border border-millet-200 p-6 shadow-soft sticky top-24 space-y-5">
            <h2 className="font-display text-xl font-semibold text-forest-900">Order Summary</h2>

            <div className="space-y-3 max-h-72 overflow-y-auto pr-1">
              {items.map((item) => (
                <div key={item.key} className="flex items-center gap-3">
                  <img
                    src={item.imageUrl}
                    alt={item.name}
                    className="w-12 h-12 rounded-xl object-cover shrink-0 bg-millet-100"
                  />
                  <div className="flex-1 min-w-0">
                    <div className="text-sm font-semibold text-forest-900 truncate">
                      {item.quantity}× {item.name}
                    </div>
                    <div className="text-[11px] text-forest-600">
                      {item.sizeLabel} • {item.sweetness}
                    </div>
                  </div>
                  <div className="text-sm font-semibold text-forest-900 tabular-nums">
                    {formatINR(item.unitPrice * item.quantity)}
                  </div>
                </div>
              ))}
            </div>

            <div className="pt-4 border-t border-millet-200 space-y-2 text-sm">
              <div className="flex justify-between text-forest-700">
                <span>Items Subtotal</span>
                <span className="tabular-nums font-medium">{formatINR(totals.subtotal)}</span>
              </div>
              <div className="flex justify-between text-forest-700">
                <span>GST (5%)</span>
                <span className="tabular-nums font-medium">{formatINR(totals.gstAmount)}</span>
              </div>
              <div className="flex justify-between text-forest-700">
                <span>Chilled Eco-Delivery</span>
                <span className="tabular-nums font-medium">
                  {totals.deliveryFee === 0 ? (
                    <span className="text-forest-700 font-semibold">FREE</span>
                  ) : (
                    formatINR(totals.deliveryFee)
                  )}
                </span>
              </div>
              <div className="pt-3 border-t border-millet-200 flex justify-between text-lg font-bold text-forest-900">
                <span>Total to Pay</span>
                <span className="tabular-nums">{formatINR(totals.totalAmount)}</span>
              </div>
            </div>

            {error && (
              <div className="rounded-xl bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-xs font-medium text-rose-700">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={creating}
              className="w-full py-3.5 px-5 rounded-full bg-forest-800 hover:bg-forest-700 disabled:opacity-60 text-millet-50 font-semibold text-sm flex items-center justify-center gap-2 shadow-soft transition-colors"
            >
              {creating ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <>
                  <Lock className="w-4 h-4" />
                  Continue to Online Payment
                </>
              )}
            </button>

            <div className="flex items-center justify-center gap-1.5 text-[11px] text-forest-600">
              <ShieldCheck className="w-3.5 h-3.5 text-forest-700" />
              Supports UPI, Cards &amp; Net Banking (Simulated Demo)
            </div>
          </div>
        </div>
      </form>

      {pendingOrder && (
        <PaymentModal
          order={pendingOrder}
          onClose={() => {
            showToast('Order saved! You can complete payment anytime in My Orders.', 'info');
            navigate(`/orders/${pendingOrder.id}`);
          }}
          onSuccess={(paidOrder) => {
            showToast(`Payment confirmed for ${paidOrder.orderNumber}!`);
            navigate(`/orders/${paidOrder.id}`);
          }}
        />
      )}
    </div>
  );
}
