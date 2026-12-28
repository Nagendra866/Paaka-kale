import React, { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Package,
  Search,
  ArrowRight,
  CreditCard,
  RefreshCw,
  ShoppingBag,
} from 'lucide-react';
import { api } from '../lib/api';
import { formatDateTime, formatINR } from '../lib/constants';
import { useToast } from '../context/ToastContext';
import { OrderStatusBadge, PaymentStatusBadge } from '../components/StatusBadge';
import PaymentModal from '../components/PaymentModal';

export default function OrdersPage() {
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [trackCode, setTrackCode] = useState('');
  const [payingOrder, setPayingOrder] = useState(null);
  const { showToast } = useToast();
  const navigate = useNavigate();

  const fetchOrders = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const data = await api.getMyOrders();
      setOrders(data.orders || []);
    } catch (err) {
      if (!silent) showToast(err.message || 'Could not load orders.', 'error');
    } finally {
      if (!silent) setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    fetchOrders();
    const timer = setInterval(() => fetchOrders(true), 6000);
    return () => clearInterval(timer);
  }, [fetchOrders]);

  const handleTrackLookup = async (e) => {
    e.preventDefault();
    if (!trackCode.trim()) return;
    try {
      const data = await api.trackOrder(trackCode.trim());
      navigate(`/orders/${data.order.id}`);
    } catch (err) {
      showToast(err.message || 'Order not found.', 'error');
    }
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-8">
        <div>
          <span className="text-xs font-bold uppercase tracking-[0.2em] text-turmeric-600 inline-flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
            Live Updates Enabled
          </span>
          <h1 className="font-display text-3xl sm:text-4xl font-semibold text-forest-900 mt-1">
            My Orders &amp; Tracking
          </h1>
          <p className="text-sm text-forest-600 mt-1">
            View your past Siridhanya orders, complete pending payments, or track status live.
          </p>
        </div>

        {/* Lookup by Order # */}
        <form onSubmit={handleTrackLookup} className="flex gap-2 w-full md:w-auto">
          <div className="relative flex-1 md:w-56">
            <Search className="w-4 h-4 text-forest-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={trackCode}
              onChange={(e) => setTrackCode(e.target.value)}
              placeholder="Track ID (e.g. PK-2026-1002)"
              className="w-full pl-9 pr-3 py-2 rounded-full bg-white border border-millet-300 text-xs font-mono focus:outline-none focus:ring-2 focus:ring-forest-600"
            />
          </div>
          <button
            type="submit"
            className="px-4 py-2 rounded-full bg-forest-800 text-millet-50 text-xs font-semibold hover:bg-forest-700"
          >
            Track
          </button>
        </form>
      </div>

      {loading ? (
        <div className="space-y-4">
          {[1, 2, 3].map((n) => (
            <div key={n} className="h-32 bg-white rounded-3xl border border-millet-200 animate-pulse" />
          ))}
        </div>
      ) : orders.length === 0 ? (
        <div className="bg-white rounded-3xl border border-millet-200 p-12 text-center shadow-soft">
          <div className="w-16 h-16 mx-auto rounded-full bg-millet-100 flex items-center justify-center mb-4">
            <ShoppingBag className="w-7 h-7 text-forest-600" />
          </div>
          <h3 className="font-display text-xl font-semibold text-forest-900">No orders yet</h3>
          <p className="text-sm text-forest-600 mt-1 max-w-sm mx-auto">
            Treat your gut to fresh Foxtail Ambali or a golden Kodo Turmeric Elixir today.
          </p>
          <Link
            to="/"
            className="inline-flex mt-5 px-6 py-2.5 rounded-full bg-forest-800 text-millet-50 text-sm font-semibold hover:bg-forest-700"
          >
            Explore Drinks
          </Link>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex items-center justify-between text-xs text-forest-600 px-1">
            <span>{orders.length} orders found</span>
            <button
              onClick={() => fetchOrders(false)}
              className="inline-flex items-center gap-1 font-semibold hover:text-forest-900"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Refresh
            </button>
          </div>

          {orders.map((order) => (
            <div
              key={order.id}
              className="bg-white rounded-3xl border border-millet-200 p-5 sm:p-6 shadow-soft hover:border-forest-300 transition-all"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-millet-100">
                <div className="flex flex-wrap items-center gap-2.5">
                  <div className="w-9 h-9 rounded-full bg-forest-50 text-forest-800 flex items-center justify-center">
                    <Package className="w-4 h-4" />
                  </div>
                  <div>
                    <div className="font-mono text-sm font-bold text-forest-900">
                      {order.orderNumber}
                    </div>
                    <div className="text-[11px] text-forest-600">
                      Placed {formatDateTime(order.createdAt)} • {order.delivery.slot}
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <PaymentStatusBadge status={order.paymentStatus} />
                  <OrderStatusBadge status={order.status} />
                </div>
              </div>

              <div className="pt-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-center gap-3 overflow-x-auto">
                  <div className="flex -space-x-2 shrink-0">
                    {order.items.slice(0, 3).map((item) => (
                      <img
                        key={item.id}
                        src={item.imageUrl}
                        alt={item.drinkName}
                        className="w-11 h-11 rounded-xl object-cover border-2 border-white shadow-sm bg-millet-100"
                      />
                    ))}
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-forest-900 truncate max-w-md">
                      {order.items.map((i) => `${i.quantity}× ${i.drinkName}`).join(', ')}
                    </div>
                    <div className="text-xs text-forest-600 mt-0.5 tabular-nums">
                      Total: <strong className="text-forest-900">{formatINR(order.totalAmount)}</strong>
                      {order.payment?.providerLabel && (
                        <span> • via {order.payment.providerLabel}</span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {order.paymentStatus === 'pending' && order.status !== 'cancelled' && (
                    <button
                      onClick={() => setPayingOrder(order)}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-turmeric-500 hover:bg-turmeric-600 text-white text-xs font-semibold transition-colors"
                    >
                      <CreditCard className="w-3.5 h-3.5" />
                      Pay Now
                    </button>
                  )}
                  <Link
                    to={`/orders/${order.id}`}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-forest-800 hover:bg-forest-700 text-millet-50 text-xs font-semibold transition-colors"
                  >
                    Track Status
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {payingOrder && (
        <PaymentModal
          order={payingOrder}
          onClose={() => setPayingOrder(null)}
          onSuccess={(paidOrder) => {
            setPayingOrder(null);
            showToast(`Payment verified for ${paidOrder.orderNumber}!`);
            fetchOrders(true);
            navigate(`/orders/${paidOrder.id}`);
          }}
        />
      )}
    </div>
  );
}
