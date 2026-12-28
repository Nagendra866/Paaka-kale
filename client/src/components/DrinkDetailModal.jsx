import React, { useState } from 'react';
import { X, Check, Minus, Plus, Clock, ShoppingBag, Sparkles } from 'lucide-react';
import { SIZE_OPTIONS, SWEETNESS_OPTIONS, computePrice, formatINR } from '../lib/constants';

export default function DrinkDetailModal({ drink, onClose, onAdd }) {
  const [sizeLabel, setSizeLabel] = useState('250 ml');
  const [sweetness, setSweetness] = useState(
    drink.tags?.includes('Zero Added Sugar') ? 'No Added Sugar' : 'Organic Jaggery'
  );
  const [quantity, setQuantity] = useState(1);

  const unitPrice = computePrice(drink.price, sizeLabel);
  const totalPrice = unitPrice * quantity;

  const handleAdd = () => {
    onAdd(drink, { sizeLabel, sweetness, quantity });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 no-print">
      <div
        className="absolute inset-0 bg-forest-900/55 backdrop-blur-sm"
        onClick={onClose}
      />

      <div className="relative bg-millet-50 rounded-3xl max-w-4xl w-full max-h-[90vh] overflow-y-auto shadow-2xl border border-millet-200 grid grid-cols-1 md:grid-cols-12">
        <button
          onClick={onClose}
          className="absolute top-4 right-4 z-10 w-9 h-9 rounded-full bg-white/90 text-forest-900 flex items-center justify-center shadow hover:bg-white"
          aria-label="Close details"
        >
          <X className="w-5 h-5" />
        </button>

        {/* Image side */}
        <div className="md:col-span-5 relative bg-millet-200 min-h-[260px]">
          <img
            src={drink.imageUrl}
            alt={drink.name}
            className="w-full h-full object-cover md:rounded-l-3xl rounded-t-3xl md:rounded-tr-none"
          />
          <div className="absolute bottom-4 left-4 right-4 flex flex-wrap gap-1.5">
            <span className="px-3 py-1 rounded-full bg-forest-900/85 text-millet-50 text-xs font-semibold backdrop-blur-xs">
              {drink.milletType}
            </span>
            <span className="px-3 py-1 rounded-full bg-white/90 text-forest-900 text-xs font-semibold inline-flex items-center gap-1">
              <Clock className="w-3 h-3 text-turmeric-600" />
              {drink.prepTimeMin} mins fresh
            </span>
          </div>
        </div>

        {/* Details side */}
        <div className="md:col-span-7 p-6 sm:p-8 flex flex-col">
          <div className="mb-4">
            <div className="text-xs font-semibold uppercase tracking-[0.16em] text-turmeric-600">
              {drink.category} • {drink.kannadaName}
            </div>
            <h2 className="font-display text-2xl sm:text-3xl font-semibold text-forest-900 mt-1">
              {drink.name}
            </h2>
            <p className="text-sm text-forest-700 mt-2 leading-relaxed">{drink.description}</p>
          </div>

          {/* Nutrition grid */}
          {drink.nutrition && (
            <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 mb-5">
              {[
                { label: 'Calories', val: drink.nutrition.calories },
                { label: 'Protein', val: drink.nutrition.protein },
                { label: 'Fiber', val: drink.nutrition.fiber },
                { label: 'Carbs', val: drink.nutrition.carbs },
                { label: 'Sugar', val: drink.nutrition.sugar },
                { label: 'GI Index', val: drink.nutrition.gi?.split(' ')[0] || 'Low' },
              ].map((n) => (
                <div
                  key={n.label}
                  className="bg-white border border-millet-200 rounded-xl p-2 text-center"
                >
                  <div className="text-xs font-bold text-forest-900 tabular-nums">{n.val}</div>
                  <div className="text-[10px] text-forest-600 uppercase tracking-wide mt-0.5">
                    {n.label}
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Benefits */}
          <div className="mb-5">
            <h4 className="text-xs font-bold uppercase tracking-wider text-forest-800 mb-2 flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-turmeric-500" />
              Wellness Benefits
            </h4>
            <ul className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
              {drink.benefits.map((b) => (
                <li key={b} className="flex items-start gap-2 text-xs text-forest-700">
                  <Check className="w-3.5 h-3.5 text-forest-600 shrink-0 mt-0.5" />
                  <span>{b}</span>
                </li>
              ))}
            </ul>
            <p className="text-[11px] text-forest-600 mt-3 pt-2.5 border-t border-millet-200">
              <strong className="text-forest-800">Ingredients:</strong> {drink.ingredients}
            </p>
          </div>

          {/* Size selector */}
          <div className="mb-4">
            <label className="text-xs font-bold uppercase tracking-wider text-forest-800 block mb-2">
              Bottle Size
            </label>
            <div className="grid grid-cols-3 gap-2">
              {SIZE_OPTIONS.map((opt) => {
                const active = sizeLabel === opt.label;
                return (
                  <button
                    key={opt.label}
                    onClick={() => setSizeLabel(opt.label)}
                    className={`p-2.5 rounded-xl border text-left transition-all ${
                      active
                        ? 'bg-forest-800 text-millet-50 border-forest-800 shadow-sm'
                        : 'bg-white text-forest-900 border-millet-300 hover:border-forest-600'
                    }`}
                  >
                    <div className="text-xs font-bold">{opt.label}</div>
                    <div
                      className={`text-[10px] mt-0.5 tabular-nums ${
                        active ? 'text-forest-100' : 'text-forest-600'
                      }`}
                    >
                      {formatINR(computePrice(drink.price, opt.label))}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Sweetness */}
          <div className="mb-6">
            <label className="text-xs font-bold uppercase tracking-wider text-forest-800 block mb-2">
              Sweetness Preference
            </label>
            <div className="flex flex-wrap gap-2">
              {SWEETNESS_OPTIONS.map((sw) => {
                const active = sweetness === sw;
                return (
                  <button
                    key={sw}
                    onClick={() => setSweetness(sw)}
                    className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition-all ${
                      active
                        ? 'bg-turmeric-500 text-white border-turmeric-500'
                        : 'bg-white text-forest-800 border-millet-300 hover:border-turmeric-400'
                    }`}
                  >
                    {sw}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Add to cart bar */}
          <div className="mt-auto flex items-center gap-3 pt-4 border-t border-millet-200">
            <div className="inline-flex items-center rounded-full bg-white border border-millet-300">
              <button
                onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                className="p-2.5 text-forest-900 hover:bg-millet-100 rounded-l-full"
              >
                <Minus className="w-4 h-4" />
              </button>
              <span className="px-3 text-sm font-bold tabular-nums">{quantity}</span>
              <button
                onClick={() => setQuantity((q) => Math.min(20, q + 1))}
                className="p-2.5 text-forest-900 hover:bg-millet-100 rounded-r-full"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>

            <button
              onClick={handleAdd}
              disabled={!drink.inStock}
              className="flex-1 py-3 px-5 rounded-full bg-forest-800 hover:bg-forest-700 disabled:bg-stone-300 text-millet-50 font-semibold text-sm flex items-center justify-center gap-2 shadow-soft transition-colors"
            >
              <ShoppingBag className="w-4 h-4" />
              {drink.inStock ? `Add to Basket • ${formatINR(totalPrice)}` : 'Currently Out of Stock'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
