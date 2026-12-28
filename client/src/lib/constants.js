export const formatINR = (amount) =>
  new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(Number(amount) || 0);

export const SIZE_OPTIONS = [
  { label: '250 ml', sub: 'Single Bottle', multiplier: 1 },
  { label: '500 ml', sub: 'Double Pack', multiplier: 1.72 },
  { label: '1 L Glass Jar', sub: 'Family Size', multiplier: 3.1 },
];

export const SWEETNESS_OPTIONS = [
  'Organic Jaggery',
  'Dates Sweetened',
  'No Added Sugar',
];

export function computePrice(basePrice, sizeLabel) {
  const opt = SIZE_OPTIONS.find((s) => s.label === sizeLabel);
  return Math.round(basePrice * (opt ? opt.multiplier : 1));
}

export const ORDER_STEPS = [
  { key: 'pending_payment', label: 'Order Placed', desc: 'Order received' },
  { key: 'confirmed', label: 'Payment Confirmed', desc: 'Verified online' },
  { key: 'preparing', label: 'Freshly Preparing', desc: 'Hand-blended fresh' },
  { key: 'out_for_delivery', label: 'Out for Delivery', desc: 'On the way chilled' },
  { key: 'delivered', label: 'Delivered', desc: 'Enjoy wellness' },
];

export const STATUS_STYLES = {
  pending_payment: {
    label: 'Payment Pending',
    bg: 'bg-amber-50',
    text: 'text-amber-800',
    border: 'border-amber-200',
    dot: 'bg-amber-500',
  },
  confirmed: {
    label: 'Confirmed',
    bg: 'bg-sky-50',
    text: 'text-sky-800',
    border: 'border-sky-200',
    dot: 'bg-sky-500',
  },
  preparing: {
    label: 'Preparing',
    bg: 'bg-turmeric-50',
    text: 'text-turmeric-600',
    border: 'border-turmeric-100',
    dot: 'bg-turmeric-500',
  },
  out_for_delivery: {
    label: 'Out for Delivery',
    bg: 'bg-indigo-50',
    text: 'text-indigo-800',
    border: 'border-indigo-200',
    dot: 'bg-indigo-500',
  },
  delivered: {
    label: 'Delivered',
    bg: 'bg-forest-50',
    text: 'text-forest-800',
    border: 'border-forest-200',
    dot: 'bg-forest-600',
  },
  cancelled: {
    label: 'Cancelled',
    bg: 'bg-rose-50',
    text: 'text-rose-700',
    border: 'border-rose-200',
    dot: 'bg-rose-500',
  },
};

export const NEXT_STATUS_MAP = {
  pending_payment: { status: 'confirmed', label: 'Mark Confirmed' },
  confirmed: { status: 'preparing', label: 'Start Preparing' },
  preparing: { status: 'out_for_delivery', label: 'Send for Delivery' },
  out_for_delivery: { status: 'delivered', label: 'Mark Delivered' },
};

export const MILLET_PILLARS = [
  {
    name: 'Foxtail',
    local: 'Navane',
    benefit: 'Nerves & Blood Sugar',
    detail: 'Balances glucose & strengthens the nervous system.',
  },
  {
    name: 'Little',
    local: 'Saame',
    benefit: 'Hormones & Iron',
    detail: 'Rich in iron & magnesium for reproductive balance.',
  },
  {
    name: 'Kodo',
    local: 'Arka',
    benefit: 'Blood & Detox',
    detail: 'High antioxidants that cleanse liver & blood.',
  },
  {
    name: 'Barnyard',
    local: 'Oodalu',
    benefit: 'Light Gut Reset',
    detail: 'Low-calorie soluble fiber for liver & thyroid care.',
  },
  {
    name: 'Browntop',
    local: 'Korale',
    benefit: 'Highest Fiber',
    detail: '12% dietary fiber for deep microbiome health.',
  },
];

export function formatDateTime(sqlOrIso) {
  if (!sqlOrIso) return '';
  const normalized = sqlOrIso.includes('T') ? sqlOrIso : `${sqlOrIso.replace(' ', 'T')}Z`;
  const d = new Date(normalized);
  if (Number.isNaN(d.getTime())) return sqlOrIso;
  return d.toLocaleString('en-IN', {
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  });
}
