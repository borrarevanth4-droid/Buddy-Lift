'use client';

import { inr, inputCls, muted } from './ui';

/**
 * What one member pays: the standard price, their own price, a percent off, or (at approval) a free year.
 * value: { mode: 'standard' | 'custom' | 'percent' | 'free', amount: string }
 */
export function pricePreview(value, standard) {
  const n = Number(value.amount);
  if (value.mode === 'free') return { pay: 0, ok: true, text: 'Free for one year. They can use BuddyLift right away.' };
  if (value.mode === 'standard') return { pay: standard, ok: true, text: `They pay the standard ${inr(standard)} for one year.` };
  if (!value.amount || !Number.isFinite(n) || n <= 0) return { pay: null, ok: false, text: value.mode === 'percent' ? 'Enter the percent off.' : 'Enter their price.' };
  if (value.mode === 'percent') {
    if (n >= 100) return { pay: 0, ok: false, text: '100% off is free: choose "Free year" instead.' };
    const pay = Math.round(standard * (1 - n / 100));
    return pay < 1 ? { pay: 0, ok: false, text: 'That leaves nothing to pay: choose "Free year".' } : { pay, ok: true, text: `They pay ${inr(pay)} instead of ${inr(standard)} (${n}% off).` };
  }
  if (n < 1) return { pay: null, ok: false, text: 'The price must be at least ₹1.' };
  if (n > standard * 10) return { pay: null, ok: false, text: `At most ${inr(standard * 10)}.` };
  return { pay: Math.round(n), ok: true, text: `They pay ${inr(Math.round(n))} for one year${n < standard ? ` (saves ${inr(standard - Math.round(n))})` : ''}.` };
}

/** The body for the API: { grantFreeMembership } or { priceInr } (null = standard). */
export function priceBody(value, standard) {
  if (value.mode === 'free') return { grantFreeMembership: true };
  const { pay } = pricePreview(value, standard);
  return { priceInr: value.mode === 'standard' || pay === standard ? null : pay };
}

export default function PricePicker({ value, onChange, standard, allowFree = true }) {
  const options = [
    { id: 'standard', title: 'Standard', hint: inr(standard) },
    { id: 'custom', title: 'Own price', hint: '₹ amount' },
    { id: 'percent', title: 'Discount', hint: '% off' },
    ...(allowFree ? [{ id: 'free', title: 'Free year', hint: 'No payment' }] : []),
  ];
  const preview = pricePreview(value, standard);
  return (
    <div className="space-y-3">
      <div className={`grid gap-2 ${allowFree ? 'grid-cols-2' : 'grid-cols-3'}`} role="radiogroup" aria-label="Membership price">
        {options.map((o) => {
          const on = value.mode === o.id;
          return (
            <button key={o.id} type="button" role="radio" aria-checked={on}
              onClick={() => onChange({ mode: o.id, amount: o.id === value.mode ? value.amount : '' })}
              className={`rounded-2xl border-2 px-3 py-2.5 text-left transition-colors ${
                on ? 'border-forest bg-forest/[0.07]' : 'border-cream-dark bg-white/70 dark:border-dk-border dark:bg-dk-surface'
              }`}>
              <div className={`text-[14px] font-bold ${on ? 'text-forest' : 'text-charcoal dark:text-dk-text'}`}>{o.title}</div>
              <div className={`text-[12px] ${muted}`}>{o.hint}</div>
            </button>
          );
        })}
      </div>
      {(value.mode === 'custom' || value.mode === 'percent') && (
        <div className="relative">
          <span className={`absolute left-4 top-1/2 -translate-y-1/2 text-[15px] font-semibold ${muted}`}>{value.mode === 'custom' ? '₹' : '%'}</span>
          <input type="number" inputMode="numeric" min="1" step="1" autoFocus aria-label={value.mode === 'custom' ? 'Their price in rupees' : 'Percent off'}
            value={value.amount} onChange={(e) => onChange({ ...value, amount: e.target.value })}
            placeholder={value.mode === 'custom' ? '2000' : '20'} className={`${inputCls} pl-9`} />
        </div>
      )}
      <p className={`text-[13px] font-medium ${preview.ok ? 'text-forest' : 'text-amber-700 dark:text-amber-300'}`}>{preview.text}</p>
    </div>
  );
}
