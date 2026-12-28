import React from 'react';
import { STATUS_STYLES } from '../lib/constants';

export function OrderStatusBadge({ status }) {
  const s = STATUS_STYLES[status] || STATUS_STYLES.pending_payment;
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold border whitespace-nowrap ${s.bg} ${s.text} ${s.border}`}
    >
      <span className={`w-1.5 h-1.5 rounded-full ${s.dot}`} />
      {s.label}
    </span>
  );
}

export function PaymentStatusBadge({ status, verificationStatus }) {
  if (verificationStatus === 'pending_verification' && status !== 'paid') {
    return (
      <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold border bg-sky-50 text-sky-800 border-sky-200">
        Verifying in Bank
      </span>
    );
  }
  const map = {
    paid: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    pending: 'bg-amber-50 text-amber-800 border-amber-200',
    failed: 'bg-rose-50 text-rose-700 border-rose-200',
    refunded: 'bg-slate-100 text-slate-700 border-slate-200',
  };
  const label = {
    paid: 'Paid Online',
    pending: 'Unpaid',
    failed: 'Failed',
    refunded: 'Refunded',
  };
  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${
        map[status] || map.pending
      }`}
    >
      {label[status] || status}
    </span>
  );
}
