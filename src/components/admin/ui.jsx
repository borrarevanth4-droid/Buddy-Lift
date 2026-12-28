'use client';

/**
 * Building blocks for the admin screens, phone first: one-line rows you tap, a detail sheet that
 * slides up from the bottom on phones (a side panel on laptops), pill tabs, search and badges.
 */
import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, m as motion } from 'framer-motion';
import { ChevronRight, Search, X } from 'lucide-react';
import useSlidingPill from '@/components/useSlidingPill';
import useBackToClose from '@/utils/useBackToClose';

/* ── Formatting ─────────────────────────────────────────────────────── */
const dateFmt = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
const dateTimeFmt = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' });
export const fmtDate = (d) => (d ? dateFmt.format(new Date(d)) : '—');
export const fmtDateTime = (d) => (d ? dateTimeFmt.format(new Date(d)) : '—');
export const inr = (n) => `₹${Number(n || 0).toLocaleString('en-IN')}`;
/** "just now", "5 min ago", "3h ago", "2d ago", else the date. */
export function ago(d) {
  if (!d) return '';
  const min = Math.round((Date.now() - new Date(d)) / 60000);
  if (min < 1) return 'just now';
  if (min < 60) return `${min} min ago`;
  if (min < 1440) return `${Math.floor(min / 60)}h ago`;
  if (min < 30 * 1440) return `${Math.floor(min / 1440)}d ago`;
  return fmtDate(d);
}
export const matches = (q, ...fields) => !q || fields.some((f) => f && String(f).toLowerCase().includes(q));

/** Payment modes as people say them. */
export const MODE_LABEL = {
  UPI: 'UPI', CARD: 'Card', NETBANKING: 'Net banking', WALLET: 'Wallet', EMI: 'EMI', PAYLATER: 'Pay later',
  BANK_TRANSFER: 'Bank transfer', CARDLESS_EMI: 'Cardless EMI', FREE_CODE: 'Free (coupon)', TEST: 'Test', RAZORPAY: 'Razorpay',
};
export const modeLabel = (m) => MODE_LABEL[m] || (m ? m.charAt(0) + m.slice(1).toLowerCase() : '—');

export const muted = 'text-charcoal-muted dark:text-dk-text-muted';

/* ── Small pieces ───────────────────────────────────────────────────── */
const TONES = {
  green: 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300',
  amber: 'bg-amber-500/15 text-amber-700 dark:text-amber-300',
  rose: 'bg-rose-500/12 text-rose-700 dark:text-rose-300',
  gray: 'bg-charcoal/5 text-charcoal-muted dark:bg-white/5 dark:text-dk-text-muted',
  teal: 'bg-forest/10 text-forest',
  purple: 'bg-purple-500/12 text-purple-700 dark:text-purple-300',
  sky: 'bg-sky-500/12 text-sky-700 dark:text-sky-300',
};
export function Badge({ tone = 'gray', children, title }) {
  return <span title={title} className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold whitespace-nowrap ${TONES[tone] || TONES.gray}`}>{children}</span>;
}

const AVATAR_TONES = ['bg-forest/15 text-forest', 'bg-sky-500/15 text-sky-700 dark:text-sky-300', 'bg-purple-500/15 text-purple-700 dark:text-purple-300', 'bg-amber-500/15 text-amber-700 dark:text-amber-300', 'bg-rose-500/15 text-rose-700 dark:text-rose-300'];
export function Avatar({ name, email, size = 40 }) {
  const text = (name || email || '?').trim();
  const initials = text.split(/[\s@._-]+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase() || '?';
  const tone = AVATAR_TONES[[...text].reduce((s, c) => s + c.charCodeAt(0), 0) % AVATAR_TONES.length];
  return (
    <span aria-hidden="true" style={{ width: size, height: size }}
      className={`shrink-0 rounded-full flex items-center justify-center font-bold text-[13px] ${tone}`}>{initials}</span>
  );
}

/** Pill tabs; scroll sideways on narrow phones. options: [{ id, label, count? }] */
export function Pills({ value, onChange, options, label, size = 'md', fit = true }) {
  const [pillRef, pillStyle] = useSlidingPill();
  const h = size === 'sm' ? 'h-8 px-3 text-[12px]' : 'h-9 px-3.5 text-[13px]';
  return (
    <div ref={pillRef} role="tablist" aria-label={label} className={`relative flex gap-1 p-1 rounded-full border bg-white/70 border-cream-dark dark:bg-dk-surface dark:border-dk-border max-w-full ${fit ? 'w-full sm:w-auto' : 'overflow-x-auto no-scrollbar'}`}>
      <span aria-hidden="true" style={pillStyle} className="absolute left-0 top-0 rounded-full gradient-forest pointer-events-none" />
      {options.map((o) => {
        const on = value === o.id;
        return (
          <button key={o.id} type="button" role="tab" aria-selected={on} data-pill-active={on} onClick={() => onChange(o.id)}
            className={`relative ${fit ? 'flex-1 min-w-0 sm:flex-none' : 'shrink-0'} ${h} rounded-full font-semibold whitespace-nowrap transition-colors ${on ? 'text-white' : 'text-charcoal-muted hover:text-charcoal dark:text-dk-text-muted dark:hover:text-dk-text'}`}>
            <span className="relative z-10 block truncate">{o.label}{o.count != null && <span className={`ml-1.5 ${on ? 'opacity-80' : 'opacity-60'}`}>{o.count}</span>}</span>
          </button>
        );
      })}
    </div>
  );
}

/** Filter chips that wrap or scroll (several can be shown, one picked). */
export function Chips({ value, onChange, options, label }) {
  return (
    <div role="group" aria-label={label} className="flex gap-2 overflow-x-auto no-scrollbar -mx-4 px-4 sm:mx-0 sm:px-0">
      {options.map((o) => {
        const on = value === o.id;
        return (
          <button key={o.id} type="button" aria-pressed={on} onClick={() => onChange(o.id)}
            className={`shrink-0 h-8 px-3 rounded-full text-[12px] font-semibold border transition-colors ${
              on ? 'bg-forest text-white border-forest' : 'bg-white/70 border-cream-dark text-charcoal-muted dark:bg-dk-surface dark:border-dk-border dark:text-dk-text-muted'
            }`}>
            {o.label}{o.count != null && <span className="ml-1 opacity-70">{o.count}</span>}
          </button>
        );
      })}
    </div>
  );
}

export function SearchBox({ value, onChange, placeholder }) {
  return (
    <div className="relative">
      <Search size={17} className={`absolute left-4 top-1/2 -translate-y-1/2 ${muted}`} />
      <input type="search" value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} aria-label={placeholder}
        className="w-full h-11 pl-11 pr-10 rounded-full border text-[15px] bg-white/80 border-cream-dark text-charcoal placeholder:text-charcoal-muted/60 focus:outline-none focus:ring-2 focus:ring-forest/15 dark:bg-dk-surface dark:border-dk-border dark:text-dk-text dark:placeholder:text-dk-text-muted" />
      {value && (
        <button type="button" onClick={() => onChange('')} aria-label="Clear search"
          className={`absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full flex items-center justify-center ${muted} hover:bg-charcoal/5`}>
          <X size={15} />
        </button>
      )}
    </div>
  );
}

/** A list in a card, with rows separated by lines. */
export function List({ children }) {
  return <ul className="rounded-3xl border overflow-hidden divide-y bg-white/80 border-cream-dark divide-cream-dark dark:bg-dk-surface dark:border-dk-border dark:divide-dk-border">{children}</ul>;
}

/** One tappable row: avatar or icon, title, subtitle and badges; something on the right. */
export function Row({ onClick, lead, title, subtitle, meta, right, dim }) {
  return (
    <li>
      <button type="button" onClick={onClick}
        className={`w-full flex items-center gap-3 px-4 py-3 min-h-[68px] text-left transition-colors hover:bg-forest/[0.04] active:bg-forest/[0.07] ${dim ? 'opacity-70' : ''}`}>
        {lead}
        <div className="flex-1 min-w-0">
          <div className="text-[15px] font-semibold truncate text-charcoal dark:text-dk-text">{title}</div>
          {subtitle && <div className={`text-[13px] truncate ${muted}`}>{subtitle}</div>}
          {meta && <div className="flex flex-wrap items-center gap-1.5 mt-1">{meta}</div>}
        </div>
        {right && <div className="shrink-0 text-right">{right}</div>}
        <ChevronRight size={18} className={`shrink-0 ${muted} opacity-60`} />
      </button>
    </li>
  );
}

export function Empty({ children }) {
  return <div className={`rounded-3xl border border-dashed px-6 py-10 text-center text-[14px] border-cream-dark dark:border-dk-border ${muted}`}>{children}</div>;
}

/** Shows a long list in pages of `step`, so phones don't render hundreds of rows at once. */
export function useVisible(list, step = 30, resetKey = '') {
  const [count, setCount] = useState(step);
  useEffect(() => { setCount(step); }, [resetKey, step]);
  const shown = useMemo(() => list.slice(0, count), [list, count]);
  return { shown, more: list.length - shown.length, showMore: () => setCount((c) => c + step) };
}
export function ShowMore({ more, onClick }) {
  if (more <= 0) return null;
  return (
    <button type="button" onClick={onClick}
      className="w-full mt-3 h-11 rounded-full border text-[14px] font-semibold text-forest bg-white/70 border-cream-dark dark:bg-dk-surface dark:border-dk-border">
      Show {Math.min(more, 30)} more <span className={`font-normal ${muted}`}>({more} left)</span>
    </button>
  );
}

/** Big tappable action in a sheet. */
const BTN = {
  primary: 'gradient-forest text-white',
  outline: 'border bg-white/80 border-cream-dark text-charcoal dark:bg-dk-surface-2 dark:border-dk-border dark:text-dk-text',
  danger: 'border border-rose-500/30 text-rose-600 dark:text-rose-400 bg-rose-500/5',
  warn: 'border border-amber-500/30 text-amber-700 dark:text-amber-300 bg-amber-500/5',
};
export function Action({ tone = 'outline', icon: Icon, children, className = '', ...props }) {
  return (
    <button type="button" {...props}
      className={`h-12 px-4 rounded-full text-[14px] font-semibold flex items-center justify-center gap-2 disabled:opacity-50 ${BTN[tone]} ${className}`}>
      {Icon && <Icon size={16} />} {children}
    </button>
  );
}

/** Label/value lines inside a sheet. */
export function Facts({ items }) {
  return (
    <dl className="rounded-2xl border divide-y border-cream-dark divide-cream-dark dark:border-dk-border dark:divide-dk-border">
      {items.filter(Boolean).map(([k, v]) => (
        <div key={k} className="flex items-start justify-between gap-4 px-4 py-2.5">
          <dt className={`text-[13px] ${muted}`}>{k}</dt>
          <dd className="text-[14px] font-medium text-right break-words min-w-0 text-charcoal dark:text-dk-text">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

export function SheetSection({ title, children, right }) {
  return (
    <section className="space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <h3 className={`text-[12px] font-bold uppercase tracking-wide ${muted}`}>{title}</h3>
        {right}
      </div>
      {children}
    </section>
  );
}

/**
 * Detail sheet: slides up from the bottom on phones (thumb-friendly, swipe area at the top), and is a
 * panel on the right on laptops. Esc or the backdrop closes it.
 */
export function Sheet({ open, onClose, title, subtitle, lead, children, footer }) {
  useBackToClose(open, onClose);
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKey);
    return () => { document.body.style.overflow = prev; window.removeEventListener('keydown', onKey); };
  }, [open, onClose]);
  if (!mounted) return null;
  return createPortal(
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-[100]" role="dialog" aria-modal="true" aria-label={typeof title === 'string' ? title : 'Details'}>
          <motion.div className="absolute inset-0 bg-charcoal/40 dark:bg-black/60" onClick={onClose}
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.18 }} />
          <motion.div
            className="absolute inset-x-0 bottom-0 max-h-[92dvh] rounded-t-[28px] md:inset-y-0 md:left-auto md:right-0 md:max-h-none md:w-[460px] md:rounded-none md:rounded-l-[28px] flex flex-col bg-cream dark:bg-dk-bg shadow-2xl"
            initial={{ y: '100%' }} animate={{ y: 0 }} exit={{ y: '100%' }}
            transition={{ type: 'spring', stiffness: 420, damping: 40 }}
          >
            <div className="md:hidden flex justify-center pt-2.5 pb-1"><span className="w-10 h-1.5 rounded-full bg-charcoal/15 dark:bg-white/15" /></div>
            <div className="flex items-start gap-3 px-5 pt-2 md:pt-6 pb-4 border-b border-cream-dark dark:border-dk-border">
              {lead}
              <div className="flex-1 min-w-0">
                <h2 className="font-display font-bold text-lg leading-tight break-words text-charcoal dark:text-dk-text">{title}</h2>
                {subtitle && <p className={`text-[13px] mt-0.5 break-all ${muted}`}>{subtitle}</p>}
              </div>
              <button type="button" onClick={onClose} aria-label="Close"
                className="shrink-0 w-10 h-10 -mr-1 rounded-full flex items-center justify-center bg-charcoal/5 dark:bg-white/5 text-charcoal-muted dark:text-dk-text-muted">
                <X size={18} />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto overscroll-contain px-5 py-5 space-y-6">{children}</div>
            {footer && (
              <div className="px-5 pt-3 pb-[calc(env(safe-area-inset-bottom,0px)+14px)] border-t border-cream-dark dark:border-dk-border bg-cream/95 dark:bg-dk-bg/95">
                {footer}
              </div>
            )}
          </motion.div>
        </div>
      )}
    </AnimatePresence>,
    document.body,
  );
}

/** Standard text input for admin forms. */
export const inputCls = 'w-full h-12 px-4 rounded-2xl border text-[15px] bg-white border-cream-dark text-charcoal placeholder:text-charcoal-muted/60 focus:outline-none focus:ring-2 focus:ring-forest/15 dark:bg-dk-surface-2 dark:border-dk-border dark:text-dk-text dark:placeholder:text-dk-text-muted';
export const labelCls = `block text-[12px] font-semibold mb-1.5 ${muted}`;

/**
 * Section tabs that always fit the screen: equal-width pills, icon above the label on phones,
 * side by side on wider screens. Sticky, so they stay reachable in long lists.
 */
export function SectionTabs({ tabs, value, onChange, badges = {}, counts = {} }) {
  const [pillRef, pillStyle] = useSlidingPill();
  return (
    <nav aria-label="Sections" className="sticky top-0 z-30 -mx-4 px-4 lg:mx-0 lg:px-0 py-3 mt-3 glass-chrome lg:bg-transparent lg:backdrop-blur-none">
      <div ref={pillRef} className="relative grid gap-1 p-1 rounded-full border bg-white/80 border-cream-dark dark:bg-dk-surface dark:border-dk-border"
        style={{ gridTemplateColumns: `repeat(${tabs.length}, minmax(0, 1fr))` }}>
        <span aria-hidden="true" style={pillStyle} className="absolute left-0 top-0 rounded-full gradient-forest pointer-events-none" />
        {tabs.map((t) => {
          const on = value === t.id;
          const badge = badges[t.id];
          return (
            <button key={t.id} type="button" onClick={() => onChange(t.id)} aria-current={on ? 'page' : undefined} data-pill-active={on}
              className={`relative h-11 rounded-full flex items-center justify-center gap-1.5 text-[13px] sm:text-[14px] font-semibold transition-colors ${
                on ? 'text-white' : 'text-charcoal-muted dark:text-dk-text-muted'
              }`}>
              <t.icon size={16} className={`relative z-10 shrink-0 ${tabs.length > 3 ? "hidden sm:block" : ""}`} />
              <span className="relative z-10 truncate">{t.label}</span>
              {!(badges[t.id] > 0) && counts[t.id] > 0 && <span className="relative z-10 text-[12px] opacity-70">{counts[t.id]}</span>}
              {badge > 0 && (
                <span className={`relative z-10 min-w-5 h-5 px-1.5 rounded-full text-[11px] font-bold flex items-center justify-center ${on ? 'bg-white/25' : 'bg-amber-500 text-white'}`}>{badge}</span>
              )}
            </button>
          );
        })}
      </div>
    </nav>
  );
}
