import React, { useEffect, useMemo, useState } from 'react';
import {
  Search,
  Plus,
  Sparkles,
  Leaf,
  Clock,
  ShieldCheck,
  ArrowDown,
  Truck,
} from 'lucide-react';
import { api } from '../lib/api';
import { formatINR, MILLET_PILLARS } from '../lib/constants';
import { useCart } from '../context/CartContext';
import { useToast } from '../context/ToastContext';
import DrinkDetailModal from '../components/DrinkDetailModal';

const CATEGORIES = [
  'All',
  'Probiotic Fermented',
  'Immunity Elixirs',
  'Cooling Classics',
  'Energy Malts',
];

export default function HomePage() {
  const [drinks, setDrinks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [category, setCategory] = useState('All');
  const [milletFilter, setMilletFilter] = useState('All');
  const [search, setSearch] = useState('');
  const [selectedDrink, setSelectedDrink] = useState(null);

  const { addItem, setIsOpen } = useCart();
  const { showToast } = useToast();

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const data = await api.getDrinks();
        if (active) setDrinks(data.drinks || []);
      } catch (err) {
        showToast(err.message || 'Could not load drinks menu.', 'error');
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [showToast]);

  const filteredDrinks = useMemo(() => {
    return drinks.filter((d) => {
      if (category !== 'All' && d.category !== category) return false;
      if (milletFilter !== 'All' && !d.milletType.toLowerCase().includes(milletFilter.toLowerCase()))
        return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        const hay = `${d.name} ${d.kannadaName} ${d.milletType} ${d.shortDesc} ${d.ingredients} ${(d.tags || []).join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [drinks, category, milletFilter, search]);

  const handleQuickAdd = (drink, options) => {
    addItem(drink, options);
    showToast(`Added ${drink.name} to your basket`);
    if (options?.openDrawer) setIsOpen(true);
  };

  return (
    <div>
      {/* Editorial Hero */}
      <section className="relative overflow-hidden bg-forest-900 text-millet-50">
        <div className="absolute inset-0 opacity-35">
          <img
            src="/images/hero-siridhanya.jpg"
            alt="Paka Kale Siridhanya millet drinks"
            className="w-full h-full object-cover object-center"
          />
        </div>
        <div className="absolute inset-0 bg-gradient-to-r from-forest-900 via-forest-900/90 to-forest-900/35" />

        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 sm:py-24 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
          <div className="lg:col-span-7 space-y-6">
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-forest-800/90 border border-forest-600/80 text-turmeric-400 text-xs font-semibold tracking-wide">
              <Sparkles className="w-3.5 h-3.5" />
              Freshly Fermented Positive Millet Drinks
            </div>

            <h1 className="font-display text-4xl sm:text-5xl lg:text-6xl font-semibold tracking-tight leading-[1.08] text-white">
              Ancient Siridhanya, <br className="hidden sm:block" />
              <span className="text-turmeric-400 italic font-medium">crafted fresh</span> for modern
              wellness.
            </h1>

            <p className="text-base sm:text-lg text-forest-100 max-w-xl leading-relaxed">
              Order gut-healing probiotic Ambali, golden Kodo Turmeric Elixirs, and nutrient-dense
              5-Millet Smoothies. Pay securely online and track every chilled bottle live to your
              doorstep.
            </p>

            <div className="flex flex-wrap items-center gap-3.5 pt-2">
              <a
                href="#menu"
                className="inline-flex items-center gap-2 px-6 py-3.5 rounded-full bg-turmeric-500 hover:bg-turmeric-600 text-white font-semibold text-sm shadow-elevated transition-all"
              >
                Explore Drinks Menu
                <ArrowDown className="w-4 h-4" />
              </a>
              <div className="flex items-center gap-4 text-xs text-forest-100 pl-2">
                <span className="inline-flex items-center gap-1.5">
                  <Truck className="w-4 h-4 text-turmeric-400" />
                  Free delivery ₹299+
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-turmeric-400" />
                  Live order tracking
                </span>
              </div>
            </div>
          </div>

          {/* Framed highlight card on desktop */}
          <div className="hidden lg:block lg:col-span-5">
            <div className="rounded-3xl overflow-hidden shadow-2xl border-4 border-millet-100/15 bg-forest-800/40 backdrop-blur-xs">
              <img
                src="/images/hero-siridhanya.jpg"
                alt="Freshly bottled Siridhanya millet elixirs"
                className="w-full h-80 object-cover"
              />
              <div className="p-4 flex items-center justify-between text-xs text-millet-100 bg-forest-900/80">
                <span className="inline-flex items-center gap-1.5 font-medium">
                  <Leaf className="w-3.5 h-3.5 text-emerald-400" />
                  No Refined Sugar • Glass Bottled
                </span>
                <span className="inline-flex items-center gap-1.5 text-turmeric-400 font-semibold">
                  <Clock className="w-3.5 h-3.5" />
                  35–45 min delivery
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 5 Positive Millets Strip */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 -mt-7 relative z-10">
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
          {MILLET_PILLARS.map((m) => {
            const active = milletFilter === m.name;
            return (
              <button
                key={m.name}
                onClick={() => {
                  setMilletFilter(active ? 'All' : m.name);
                  document.getElementById('menu')?.scrollIntoView({ behavior: 'smooth' });
                }}
                className={`text-left p-3.5 rounded-2xl border transition-all shadow-soft ${
                  active
                    ? 'bg-forest-800 text-millet-50 border-forest-800 -translate-y-0.5'
                    : 'bg-white text-forest-900 border-millet-200 hover:border-forest-500 hover:-translate-y-0.5'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-display font-semibold text-base">{m.name}</span>
                  <span
                    className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${
                      active ? 'bg-turmeric-500 text-white' : 'bg-millet-100 text-turmeric-600'
                    }`}
                  >
                    {m.local}
                  </span>
                </div>
                <div
                  className={`text-[11px] font-semibold mt-1 ${
                    active ? 'text-turmeric-400' : 'text-forest-700'
                  }`}
                >
                  {m.benefit}
                </div>
                <p
                  className={`text-[11px] mt-0.5 leading-snug ${
                    active ? 'text-forest-100' : 'text-forest-600'
                  }`}
                >
                  {m.detail}
                </p>
              </button>
            );
          })}
        </div>
      </section>

      {/* Drinks Menu Section */}
      <section id="menu" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-14 pb-8">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-5 mb-8">
          <div>
            <span className="text-xs font-bold uppercase tracking-[0.2em] text-turmeric-600">
              Handcrafted Daily Menu
            </span>
            <h2 className="font-display text-3xl sm:text-4xl font-semibold text-forest-900 mt-1">
              Pure Siridhanya Drinks
            </h2>
            <p className="text-sm text-forest-600 mt-1">
              Click any drink to view nutrition facts, customize bottle size &amp; natural sweetness.
            </p>
          </div>

          {/* Search */}
          <div className="relative w-full md:w-80">
            <Search className="w-4 h-4 text-forest-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search Navane, turmeric, probiotic…"
              className="w-full pl-10 pr-4 py-2.5 rounded-full bg-white border border-millet-300 text-sm focus:outline-none focus:ring-2 focus:ring-forest-600 shadow-sm"
            />
          </div>
        </div>

        {/* Category filter pills */}
        <div className="flex flex-wrap items-center gap-2 mb-8">
          {CATEGORIES.map((cat) => {
            const active = category === cat;
            return (
              <button
                key={cat}
                onClick={() => setCategory(cat)}
                className={`px-4 py-2 rounded-full text-xs sm:text-sm font-semibold transition-all border ${
                  active
                    ? 'bg-forest-800 text-millet-50 border-forest-800 shadow-sm'
                    : 'bg-white text-forest-800 border-millet-300 hover:border-forest-600'
                }`}
              >
                {cat}
              </button>
            );
          })}
          {milletFilter !== 'All' && (
            <button
              onClick={() => setMilletFilter('All')}
              className="px-3.5 py-2 rounded-full text-xs font-semibold bg-turmeric-100 text-turmeric-600 border border-turmeric-400/40 hover:bg-turmeric-50"
            >
              Millet: {milletFilter} ×
            </button>
          )}
        </div>

        {/* Drinks Grid */}
        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {[1, 2, 3, 4, 5, 6].map((n) => (
              <div
                key={n}
                className="bg-white rounded-3xl border border-millet-200 overflow-hidden animate-pulse"
              >
                <div className="aspect-[4/3] bg-millet-200" />
                <div className="p-5 space-y-3">
                  <div className="h-4 bg-millet-200 rounded w-1/3" />
                  <div className="h-6 bg-millet-200 rounded w-2/3" />
                  <div className="h-10 bg-millet-100 rounded" />
                </div>
              </div>
            ))}
          </div>
        ) : filteredDrinks.length === 0 ? (
          <div className="text-center py-16 bg-white rounded-3xl border border-millet-200">
            <h3 className="font-display text-xl font-semibold text-forest-900">
              No matching drinks found
            </h3>
            <p className="text-sm text-forest-600 mt-1">
              Try clearing your filters or searching another Siridhanya millet.
            </p>
            <button
              onClick={() => {
                setCategory('All');
                setMilletFilter('All');
                setSearch('');
              }}
              className="mt-4 px-5 py-2 rounded-full bg-forest-800 text-millet-50 text-xs font-semibold"
            >
              Reset Filters
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {filteredDrinks.map((drink) => (
              <article
                key={drink.id}
                className="group bg-white rounded-3xl border border-millet-200 overflow-hidden shadow-soft hover:shadow-elevated transition-all duration-300 flex flex-col"
              >
                {/* Photo */}
                <button
                  onClick={() => setSelectedDrink(drink)}
                  className="relative aspect-[4/3] overflow-hidden bg-millet-100 text-left block w-full"
                >
                  <img
                    src={drink.imageUrl}
                    alt={drink.name}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                    loading="lazy"
                  />
                  <div className="absolute top-3 left-3 flex flex-wrap gap-1.5">
                    <span className="px-2.5 py-1 rounded-full bg-forest-900/85 text-millet-50 text-[11px] font-semibold backdrop-blur-xs">
                      {drink.milletType}
                    </span>
                    {drink.isFeatured && (
                      <span className="px-2.5 py-1 rounded-full bg-turmeric-500 text-white text-[11px] font-semibold">
                        Bestseller
                      </span>
                    )}
                  </div>
                  {!drink.inStock && (
                    <div className="absolute inset-0 bg-forest-900/55 flex items-center justify-center">
                      <span className="px-4 py-1.5 rounded-full bg-white text-forest-900 text-xs font-bold uppercase tracking-wider">
                        Sold Out Today
                      </span>
                    </div>
                  )}
                </button>

                {/* Body */}
                <div className="p-5 flex-1 flex flex-col">
                  <div className="flex items-start justify-between gap-2">
                    <button
                      onClick={() => setSelectedDrink(drink)}
                      className="text-left group-hover:text-forest-700 transition-colors"
                    >
                      <div className="text-[11px] font-semibold uppercase tracking-wider text-turmeric-600">
                        {drink.kannadaName} • {drink.volumeMl} ml
                      </div>
                      <h3 className="font-display text-xl font-semibold text-forest-900 mt-0.5 leading-snug">
                        {drink.name}
                      </h3>
                    </button>
                    <span className="font-display text-xl font-bold text-forest-900 tabular-nums shrink-0">
                      {formatINR(drink.price)}
                    </span>
                  </div>

                  <p className="text-xs sm:text-sm text-forest-600 mt-2 leading-relaxed line-clamp-2">
                    {drink.shortDesc}
                  </p>

                  {/* Nutrition micro-tags */}
                  <div className="flex flex-wrap gap-1.5 mt-3.5">
                    {drink.nutrition && (
                      <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-millet-100 text-forest-800 border border-millet-200 tabular-nums">
                        {drink.nutrition.calories} kcal • {drink.nutrition.fiber} fiber
                      </span>
                    )}
                    {drink.tags?.slice(0, 2).map((tag) => (
                      <span
                        key={tag}
                        className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-forest-50 text-forest-700"
                      >
                        {tag}
                      </span>
                    ))}
                  </div>

                  {/* Footer CTA */}
                  <div className="mt-auto pt-4 flex items-center gap-2">
                    <button
                      onClick={() => setSelectedDrink(drink)}
                      className="flex-1 py-2.5 px-3 rounded-full border border-millet-300 text-forest-800 text-xs font-semibold hover:border-forest-600 hover:bg-millet-50 transition-colors"
                    >
                      Customize
                    </button>
                    <button
                      disabled={!drink.inStock}
                      onClick={() =>
                        handleQuickAdd(drink, {
                          sizeLabel: '250 ml',
                          sweetness: drink.tags?.includes('Zero Added Sugar')
                            ? 'No Added Sugar'
                            : 'Organic Jaggery',
                          quantity: 1,
                        })
                      }
                      className="flex-1 py-2.5 px-3 rounded-full bg-forest-800 hover:bg-forest-700 disabled:bg-stone-300 text-millet-50 text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Add
                    </button>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      {selectedDrink && (
        <DrinkDetailModal
          drink={selectedDrink}
          onClose={() => setSelectedDrink(null)}
          onAdd={(drink, opts) => {
            addItem(drink, opts);
            showToast(`Added ${opts.quantity}× ${drink.name} (${opts.sizeLabel})`);
            setIsOpen(true);
          }}
        />
      )}
    </div>
  );
}
