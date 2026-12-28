import React from 'react';
import { useNavigate } from 'react-router-dom';
import { X, Plus, Minus, Trash2, ShoppingBag, ArrowRight, Sparkles } from 'lucide-react';
import { useCart } from '../context/CartContext';
import { useAuth } from '../context/AuthContext';
import { formatINR } from '../lib/constants';

export default function CartDrawer() {
  const { items, isOpen, setIsOpen, updateQuantity, removeItem, totals } = useCart();
  const { user } = useAuth();
  const navigate = useNavigate();

  if (!isOpen) return null;

  const progress = Math.min(100, (totals.subtotal / 299) * 100);

  const handleCheckout = () => {
    setIsOpen(false);
    if (!user) {
      navigate('/login?redirect=/checkout');
    } else {
      navigate('/checkout');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end no-print">
      <div
        className="absolute inset-0 bg-forest-900/45 backdrop-blur-xs"
        onClick={() => setIsOpen(false)}
      />

      <aside className="relative w-full max-w-md bg-millet-50 h-full shadow-2xl flex flex-col animate-in">
        {/* Header */}
        <div className="px-6 py-4 bg-white border-b border-millet-200 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <ShoppingBag className="w-5 h-5 text-forest-800" />
            <h2 className="font-display text-xl font-semibold text-forest-900">
              Your Basket
            </h2>
            <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-forest-100 text-forest-800 tabular-nums">
              {totals.count} {totals.count === 1 ? 'drink' : 'drinks'}
            </span>
          </div>
          <button
            onClick={() => setIsOpen(false)}
            className="p-2 rounded-full hover:bg-millet-100 text-forest-700"
            aria-label="Close cart"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Free delivery meter */}
        {items.length > 0 && (
          <div className="px-6 py-3 bg-forest-50 border-b border-forest-100">
            <div className="flex items-center justify-between text-xs font-medium text-forest-800 mb-1.5">
              <span className="inline-flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-turmeric-500" />
                {totals.freeDeliveryRemaining > 0
                  ? `Add ${formatINR(totals.freeDeliveryRemaining)} more for free chilled delivery`
                  : 'Unlocked free chilled eco-delivery!'}
              </span>
              <span className="tabular-nums font-semibold">{Math.round(progress)}%</span>
            </div>
            <div className="w-full h-1.5 rounded-full bg-forest-200/70 overflow-hidden">
              <div
                className="h-full bg-forest-700 rounded-full transition-all duration-300"
                style={{ width: `${progress}%` }}
              />
            </div>
          </div>
        )}

        {/* Items */}
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-4">
          {items.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center py-12">
              <div className="w-16 h-16 rounded-full bg-millet-200/80 flex items-center justify-center mb-4">
                <ShoppingBag className="w-7 h-7 text-forest-600" />
              </div>
              <h3 className="font-display text-lg font-semibold text-forest-900">
                Your basket is empty
              </h3>
              <p className="text-sm text-forest-600 mt-1 max-w-xs">
                Explore our fresh probiotic Ambali, golden Turmeric Elixirs, and 5-millet smoothies.
              </p>
              <button
                onClick={() => setIsOpen(false)}
                className="mt-5 px-5 py-2.5 rounded-full bg-forest-800 text-millet-50 text-sm font-semibold hover:bg-forest-700 transition-colors"
              >
                Browse Drinks
              </button>
            </div>
          ) : (
            items.map((item) => (
              <div
                key={item.key}
                className="flex gap-3.5 p-3 rounded-2xl bg-white border border-millet-200 shadow-sm"
              >
                <img
                  src={item.imageUrl}
                  alt={item.name}
                  className="w-20 h-20 rounded-xl object-cover shrink-0 bg-millet-100"
                />
                <div className="flex-1 min-w-0">
                  <div className="flex items-start justify-between gap-2">
                    <h4 className="font-semibold text-sm text-forest-900 truncate">
                      {item.name}
                    </h4>
                    <button
                      onClick={() => removeItem(item.key)}
                      className="text-forest-400 hover:text-rose-600 transition-colors"
                      aria-label="Remove item"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                  <div className="text-[11px] text-forest-600 mt-0.5">
                    {item.sizeLabel} • {item.sweetness}
                  </div>
                  <div className="flex items-center justify-between mt-3">
                    <div className="inline-flex items-center rounded-full border border-millet-300 bg-millet-50">
                      <button
                        onClick={() => updateQuantity(item.key, -1)}
                        className="p-1.5 text-forest-800 hover:bg-millet-200 rounded-l-full"
                        aria-label="Decrease quantity"
                      >
                        <Minus className="w-3.5 h-3.5" />
                      </button>
                      <span className="px-2.5 text-xs font-bold tabular-nums text-forest-900">
                        {item.quantity}
                      </span>
                      <button
                        onClick={() => updateQuantity(item.key, 1)}
                        className="p-1.5 text-forest-800 hover:bg-millet-200 rounded-r-full"
                        aria-label="Increase quantity"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <span className="font-semibold text-sm text-forest-900 tabular-nums">
                      {formatINR(item.unitPrice * item.quantity)}
                    </span>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Summary & CTA */}
        {items.length > 0 && (
          <div className="p-6 bg-white border-t border-millet-200 space-y-4">
            <div className="space-y-1.5 text-sm">
              <div className="flex justify-between text-forest-700">
                <span>Subtotal</span>
                <span className="tabular-nums font-medium">{formatINR(totals.subtotal)}</span>
              </div>
              <div className="flex justify-between text-forest-700">
                <span>GST (5%)</span>
                <span className="tabular-nums font-medium">{formatINR(totals.gstAmount)}</span>
              </div>
              <div className="flex justify-between text-forest-700">
                <span>Chilled Delivery</span>
                <span className="tabular-nums font-medium">
                  {totals.deliveryFee === 0 ? (
                    <span className="text-forest-700 font-semibold">FREE</span>
                  ) : (
                    formatINR(totals.deliveryFee)
                  )}
                </span>
              </div>
              <div className="pt-2.5 border-t border-millet-200 flex justify-between text-base font-bold text-forest-900">
                <span>Total Payable</span>
                <span className="tabular-nums">{formatINR(totals.totalAmount)}</span>
              </div>
            </div>

            <button
              onClick={handleCheckout}
              className="w-full py-3.5 px-5 rounded-full bg-forest-800 hover:bg-forest-700 text-millet-50 font-semibold text-sm flex items-center justify-center gap-2 shadow-soft transition-all"
            >
              {user ? 'Proceed to Payment' : 'Sign In & Checkout'}
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        )}
      </aside>
    </div>
  );
}
