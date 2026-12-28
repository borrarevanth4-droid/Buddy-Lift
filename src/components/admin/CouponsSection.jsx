'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Copy, Pause, Play, Plus, Ticket } from 'lucide-react';
import API_BASE_URL from '@/utils/apiConfig';
import { useDialog } from '@/components/DialogProvider';
import {
  Action, Avatar, Badge, Empty, Facts, fmtDate, fmtDateTime, inputCls, inr, labelCls, List, matches, modeLabel, muted,
  Pills, Row, SearchBox, Sheet, SheetSection, ShowMore, useVisible,
} from './ui';

const EMPTY = { code: '', type: 'PERCENT', value: '', maxUses: '', expiresAt: '', allowedEmails: '', note: '' };

export function couponState(c) {
  if (!c.isActive) return { id: 'paused', tone: 'gray', label: 'Paused' };
  if (c.expiresAt && new Date(c.expiresAt) <= new Date()) return { id: 'ended', tone: 'rose', label: 'Expired' };
  if (c.maxUses != null && c.usedCount >= c.maxUses) return { id: 'ended', tone: 'amber', label: 'Used up' };
  return { id: 'active', tone: 'green', label: 'Active' };
}
const off = (c) => (c.type === 'PERCENT' ? `${c.value}% off` : `${inr(c.value)} off`);

/** Coupons: create, pause/resume, and see who used each one and when. */
export default function CouponsSection() {
  const { confirm, notify } = useDialog();
  const [codes, setCodes] = useState(null);
  const [listPrice, setListPrice] = useState(null);
  const [error, setError] = useState('');
  const [tab, setTab] = useState('active');
  const [q, setQ] = useState('');
  const [openId, setOpenId] = useState(null);
  const [detail, setDetail] = useState(null);
  const [creating, setCreating] = useState(false);
  const [form, setForm] = useState(EMPTY);
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await fetch(`${API_BASE_URL}/api/admin/discount-codes`, { cache: 'no-store' });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.message || 'Could not load coupons.');
      setCodes(body.data || []);
      setListPrice(body.listPriceInr);
      setError('');
    } catch (e) { setError(e.message); }
  }, []);
  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    if (!openId) return undefined;
    let live = true;
    setDetail(null);
    fetch(`${API_BASE_URL}/api/admin/discount-codes/${openId}`, { cache: 'no-store' })
      .then((r) => r.json()).then((d) => { if (live) setDetail(d); }).catch(() => { if (live) setDetail({ uses: [] }); });
    return () => { live = false; };
  }, [openId]);

  const query = q.trim().toLowerCase();
  const all = codes || [];
  const counts = useMemo(() => all.reduce((acc, c) => { const s = couponState(c).id; acc[s] = (acc[s] || 0) + 1; return acc; }, {}), [all]);
  const list = useMemo(() => all.filter((c) => (tab === 'all' || couponState(c).id === tab) && matches(query, c.code, c.note, ...(c.allowedEmails || []))), [all, tab, query]);
  const { shown, more, showMore } = useVisible(list, 30, `${tab}|${query}`);
  const open = all.find((c) => c.id === openId) || null;

  const set = (k) => (e) => { setForm((f) => ({ ...f, [k]: e.target.value })); setFormError(''); };
  const preview = (() => {
    const v = Number(form.value);
    if (!listPrice || !v || v <= 0) return 'Each member can use a coupon once.';
    const cut = form.type === 'PERCENT' ? Math.round((listPrice * Math.min(v, 100)) / 100) : Math.min(v, listPrice);
    const pay = listPrice - cut < 1 ? 0 : listPrice - cut;
    return pay === 0 ? 'Members pay nothing (free year).' : `On the standard price: ${inr(pay)} instead of ${inr(listPrice)}. Members with their own price get the same ${form.type === 'PERCENT' ? 'percent' : 'amount'} off theirs.`;
  })();

  const create = async (e) => {
    e.preventDefault();
    setSaving(true);
    setFormError('');
    try {
      const res = await fetch(`${API_BASE_URL}/api/admin/discount-codes`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          code: form.code, type: form.type, value: form.value,
          maxUses: form.maxUses ? Number(form.maxUses) : null,
          expiresAt: form.expiresAt ? new Date(`${form.expiresAt}T23:59:59+05:30`).toISOString() : null, // end of that day, India time
          allowedEmails: form.allowedEmails.split(/[\s,;]+/).map((s) => s.trim()).filter(Boolean),
          note: form.note || null,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.message || 'Could not create the coupon.');
      setCodes((prev) => [data.code, ...(prev || [])]);
      setForm(EMPTY);
      setCreating(false);
      setTab('active');
      notify(data.message, 'success');
    } catch (err) { setFormError(err.message); } finally { setSaving(false); }
  };

  const toggle = async (c) => {
    if (c.isActive && !(await confirm({ title: `Pause ${c.code}?`, message: 'Members can\'t use it until you resume it. Payments already made are not affected.', confirmLabel: 'Pause', tone: 'warning' }))) return;
    setBusy(true);
    try {
      const res = await fetch(`${API_BASE_URL}/api/admin/discount-codes/${c.id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ isActive: !c.isActive }) });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.message || 'Could not update the coupon.');
      setCodes((prev) => prev.map((x) => (x.id === c.id ? data.code : x)));
      notify(data.message, 'success');
    } catch (err) { notify(err.message, 'error'); } finally { setBusy(false); }
  };
  const copy = async (text) => {
    try { await navigator.clipboard.writeText(text); notify(`Copied ${text}`, 'success'); } catch { notify('Could not copy.', 'error'); }
  };

  if (error && !codes) return <p role="alert" className="p-4 rounded-2xl bg-rose-500/10 text-rose-600 text-sm">{error}</p>;

  return (
    <div className="space-y-3">
      <Action tone="primary" icon={Plus} onClick={() => { setForm(EMPTY); setFormError(''); setCreating(true); }} className="w-full sm:w-auto sm:px-6">New coupon</Action>
      <Pills label="Coupons" value={tab} onChange={setTab}
        options={[{ id: 'active', label: 'Active', count: counts.active || 0 }, { id: 'paused', label: 'Paused', count: counts.paused || 0 }, { id: 'ended', label: 'Ended', count: counts.ended || 0 }, { id: 'all', label: 'All', count: all.length }]} />
      <SearchBox value={q} onChange={setQ} placeholder="Search coupon, note or email" />

      {!codes ? <p className={`text-sm ${muted}`}>Loading coupons…</p> : list.length === 0 ? (
        <Empty>{query ? `No coupons match "${q.trim()}".` : tab === 'active' ? 'No active coupons. Tap "New coupon" to make one.' : 'Nothing here.'}</Empty>
      ) : (
        <>
          <List>
            {shown.map((c) => {
              const st = couponState(c);
              return (
                <Row key={c.id} onClick={() => setOpenId(c.id)}
                  lead={<span className="w-10 h-10 shrink-0 rounded-full flex items-center justify-center bg-forest/10 text-forest"><Ticket size={18} /></span>}
                  title={<span className="font-mono">{c.code}</span>}
                  subtitle={`${off(c)} · used ${c.usedCount}${c.maxUses != null ? ` of ${c.maxUses}` : ''}`}
                  meta={<>
                    <Badge tone={st.tone}>{st.label}</Badge>
                    <span className={`text-[12px] ${muted}`}>{c.expiresAt ? `until ${fmtDate(c.expiresAt)}` : 'no expiry'}{c.allowedEmails?.length ? ` · ${c.allowedEmails.length} email${c.allowedEmails.length === 1 ? '' : 's'} only` : ''}</span>
                  </>}
                />
              );
            })}
          </List>
          <ShowMore more={more} onClick={showMore} />
        </>
      )}

      {/* One coupon: details and who used it */}
      <Sheet open={!!open} onClose={() => setOpenId(null)} title={open?.code} subtitle={open ? `${off(open)} · ${couponState(open).label}` : ''}
        lead={<span className="w-11 h-11 shrink-0 rounded-full flex items-center justify-center bg-forest/10 text-forest"><Ticket size={20} /></span>}
        footer={open && (
          <div className="flex gap-2">
            <Action icon={Copy} onClick={() => copy(open.code)} className="px-5">Copy</Action>
            <Action tone={open.isActive ? 'warn' : 'primary'} icon={open.isActive ? Pause : Play} onClick={() => toggle(open)} disabled={busy} className="flex-1">
              {open.isActive ? 'Pause coupon' : 'Resume coupon'}
            </Action>
          </div>
        )}>
        {open && (
          <>
            <SheetSection title="Coupon">
              <Facts items={[
                ['Discount', off(open)],
                ['Used', `${open.usedCount}${open.maxUses != null ? ` of ${open.maxUses}` : ' (no limit)'}`],
                ['Expires', open.expiresAt ? fmtDateTime(open.expiresAt) : 'Never'],
                ['Who can use it', open.allowedEmails?.length ? open.allowedEmails.join(', ') : 'Anyone (once each)'],
                ['Created', fmtDateTime(open.createdAt)],
                open.note && ['Note', open.note],
              ]} />
            </SheetSection>
            <SheetSection title={`Used by${detail?.uses ? ` (${detail.uses.length})` : ''}`}
              right={detail?.totals?.uses ? <span className={`text-[12px] ${muted}`}>saved {inr(detail.totals.discountInr)} in total</span> : null}>
              {!detail ? <p className={`text-[13px] ${muted}`}>Loading…</p> : detail.uses?.length === 0 ? (
                <p className={`text-[13px] ${muted}`}>Nobody has used it yet.</p>
              ) : (
                <ul className="rounded-2xl border divide-y border-cream-dark divide-cream-dark dark:border-dk-border dark:divide-dk-border">
                  {detail.uses.map((u) => (
                    <li key={u.id} className="flex items-center gap-3 px-3.5 py-3">
                      <Avatar name={u.member?.fullName} email={u.member?.email} size={36} />
                      <div className="flex-1 min-w-0">
                        <div className="text-[14px] font-semibold truncate">{u.member?.fullName || 'Removed member'}</div>
                        <div className={`text-[12px] truncate ${muted}`}>{fmtDateTime(u.paidAt)}{u.mode && u.mode !== 'FREE_CODE' ? ` · ${modeLabel(u.mode)}` : ''}</div>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="text-[14px] font-bold">{u.paidInr ? inr(u.paidInr) : 'Free'}</div>
                        <div className="text-[12px] text-forest">−{inr(u.discountInr)}</div>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </SheetSection>
          </>
        )}
      </Sheet>

      {/* New coupon */}
      <Sheet open={creating} onClose={() => setCreating(false)} title="New coupon" subtitle="Members type it on the payment page."
        footer={<Action tone="primary" className="w-full" onClick={create} disabled={saving || !form.code || !form.value}>{saving ? 'Creating…' : 'Create coupon'}</Action>}>
        <form onSubmit={create} className="space-y-4">
          <div>
            <label className={labelCls} htmlFor="cp-code">Coupon code</label>
            <input id="cp-code" className={`${inputCls} uppercase font-mono`} value={form.code} maxLength={30} placeholder="LAUNCH20" autoCapitalize="characters"
              onChange={(e) => { setForm((f) => ({ ...f, code: e.target.value.toUpperCase().replace(/\s/g, '') })); setFormError(''); }} />
          </div>
          <div>
            <span className={labelCls}>Discount</span>
            <div className="grid grid-cols-2 gap-2 mb-2.5" role="radiogroup" aria-label="Discount type">
              {[['PERCENT', 'Percent off', 'e.g. 20% off'], ['FIXED', 'Rupees off', 'e.g. ₹500 off']].map(([id, title, hint]) => {
                const on = form.type === id;
                return (
                  <button key={id} type="button" role="radio" aria-checked={on} onClick={() => setForm((f) => ({ ...f, type: id }))}
                    className={`rounded-2xl border-2 px-3.5 py-2.5 text-left transition-colors ${on ? 'border-forest bg-forest/[0.07]' : 'border-cream-dark bg-white/70 dark:border-dk-border dark:bg-dk-surface'}`}>
                    <div className={`text-[15px] font-bold ${on ? 'text-forest' : 'text-charcoal dark:text-dk-text'}`}>{id === 'PERCENT' ? '%' : '₹'} {title}</div>
                    <div className={`text-[12px] ${muted}`}>{hint}</div>
                  </button>
                );
              })}
            </div>
            <div className="relative">
              <span className={`absolute left-4 top-1/2 -translate-y-1/2 text-[15px] font-semibold ${muted}`}>{form.type === 'PERCENT' ? '%' : '₹'}</span>
              <input aria-label={form.type === 'PERCENT' ? 'Percent off' : 'Rupees off'} className={`${inputCls} pl-9`} type="number" inputMode="numeric" min="1" step="1"
                max={form.type === 'PERCENT' ? 100 : undefined} value={form.value} onChange={set('value')} placeholder={form.type === 'PERCENT' ? '20' : '500'} />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={labelCls} htmlFor="cp-max">Max uses</label>
              <input id="cp-max" className={inputCls} type="number" inputMode="numeric" min="1" value={form.maxUses} onChange={set('maxUses')} placeholder="No limit" />
            </div>
            <div>
              <label className={labelCls} htmlFor="cp-exp">Last day</label>
              <input id="cp-exp" className={inputCls} type="date" value={form.expiresAt} onChange={set('expiresAt')} />
            </div>
          </div>
          <div>
            <label className={labelCls} htmlFor="cp-emails">Only for these emails (optional)</label>
            <textarea id="cp-emails" rows={3} className={`${inputCls} h-auto py-3`} value={form.allowedEmails} onChange={set('allowedEmails')}
              placeholder="Leave empty for anyone, or list emails separated by commas" />
          </div>
          <div>
            <label className={labelCls} htmlFor="cp-note">Note (only admins see it)</label>
            <input id="cp-note" className={inputCls} maxLength={200} value={form.note} onChange={set('note')} placeholder="e.g. Launch offer" />
          </div>
          <p className="text-[13px] text-forest">{preview}</p>
          {formError && <p role="alert" className="text-[13px] text-rose-600">{formError}</p>}
          <button type="submit" className="hidden" aria-hidden="true" tabIndex={-1} />
        </form>
      </Sheet>
    </div>
  );
}
