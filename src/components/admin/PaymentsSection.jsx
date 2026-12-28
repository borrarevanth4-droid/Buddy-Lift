'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Copy, CreditCard } from 'lucide-react';
import API_BASE_URL from '@/utils/apiConfig';
import { useDialog } from '@/components/DialogProvider';
import useAutoRefresh from '@/utils/useAutoRefresh';
import {
  ago, Avatar, Badge, Chips, Empty, Facts, fmtDateTime, inr, List, matches, modeLabel, muted, Pills, Row, SearchBox,
  Sheet, SheetSection, ShowMore, useVisible,
} from './ui';

const STATUS = [
  { id: 'PAID', label: 'Paid' },
  { id: 'CREATED', label: 'Pending' },
  { id: 'all', label: 'All' },
];
const STATUS_BADGE = { PAID: ['green', 'Paid'], CREATED: ['amber', 'Not finished'], FAILED: ['rose', 'Failed'] };

/** Every membership payment: who paid, how much, how (UPI, card…), when, and with which coupon. */
export default function PaymentsSection() {
  const { notify } = useDialog();
  const [status, setStatus] = useState('PAID');
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [mode, setMode] = useState('all');
  const [q, setQ] = useState('');
  const [openId, setOpenId] = useState(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch(`${API_BASE_URL}/api/admin/payments?status=${status}`, { cache: 'no-store' });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.message || 'Could not load payments.');
      setData(body);
      setError('');
    } catch (e) {
      setError(e.message);
    }
  }, [status]);
  useEffect(() => { setData(null); load(); }, [load]);
  useAutoRefresh(load, 60_000);

  const query = q.trim().toLowerCase();
  const rows = data?.data || [];
  const modes = useMemo(() => {
    const c = {};
    for (const p of rows) if (p.mode) c[p.mode] = (c[p.mode] || 0) + 1;
    return Object.entries(c).sort((a, b) => b[1] - a[1]);
  }, [rows]);
  const list = useMemo(
    () => rows.filter((p) => (mode === 'all' || p.mode === mode) && matches(query, p.member?.fullName, p.member?.email, p.code, p.razorpayPaymentId, p.razorpayOrderId)),
    [rows, mode, query],
  );
  const { shown, more, showMore } = useVisible(list, 30, `${status}|${mode}|${query}`);
  const open = rows.find((p) => p.id === openId) || null;
  const copy = async (text) => {
    try { await navigator.clipboard.writeText(text); notify('Copied', 'success'); } catch { notify('Could not copy.', 'error'); }
  };


  return (
    <div className="space-y-3">
      {/* Totals */}
      <div className="grid grid-cols-3 gap-2">
        {[
          ['Collected', data ? inr(data.totalPaidInr) : '…'],
          ['Payments', data ? data.totalCount : '…'],
          ['Coupon savings', data ? inr(data.totalDiscountInr) : '…'],
        ].map(([k, v]) => (
          <div key={k} className="rounded-2xl border p-3 bg-white/80 border-cream-dark dark:bg-dk-surface dark:border-dk-border">
            <div className="text-[17px] sm:text-xl font-bold truncate text-charcoal dark:text-dk-text">{v}</div>
            <div className={`text-[11px] sm:text-[12px] font-medium ${muted}`}>{k}</div>
          </div>
        ))}
      </div>
      {data?.byMode?.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {data.byMode.map((m) => <Badge key={m.mode} tone="teal">{modeLabel(m.mode)} · {m.count} · {inr(m.paidInr)}</Badge>)}
        </div>
      )}

      <Pills label="Payment status" value={status} onChange={(s) => { setStatus(s); setMode('all'); }}
        options={STATUS.map((s) => ({ ...s, count: s.id === 'all' ? undefined : data?.counts?.[s.id] ?? 0 }))} />
      <SearchBox value={q} onChange={setQ} placeholder="Search member, coupon or payment ID" />
      {modes.length > 1 && (
        <Chips label="Payment mode" value={mode} onChange={setMode}
          options={[{ id: 'all', label: 'All modes' }, ...modes.map(([m, n]) => ({ id: m, label: modeLabel(m), count: n }))]} />
      )}

      {error && !data ? <p role="alert" className="p-4 rounded-2xl bg-rose-500/10 text-rose-600 text-sm">{error}</p> : !data ? <p className={`text-sm ${muted}`}>Loading payments…</p> : list.length === 0 ? (
        <Empty>{query || mode !== 'all' ? 'No payments match.' : status === 'PAID' ? 'No payments yet.' : 'Nothing here.'}</Empty>
      ) : (
        <>
          <List>
            {shown.map((p) => {
              const [tone, label] = STATUS_BADGE[p.status] || ['gray', p.status];
              return (
                <Row key={p.id} onClick={() => setOpenId(p.id)}
                  lead={<Avatar name={p.member?.fullName} email={p.member?.email} />}
                  title={p.member?.fullName || p.member?.email || 'Removed member'}
                  subtitle={`${fmtDateTime(p.paidAt || p.createdAt)}`}
                  meta={<>
                    {status === 'all' && <Badge tone={tone}>{label}</Badge>}
                    {p.mode && <Badge tone="teal"><CreditCard size={11} /> {modeLabel(p.mode)}{p.modeDetail ? ` · ${p.modeDetail}` : ''}</Badge>}
                    {p.code && <Badge tone="purple">{p.code}</Badge>}
                  </>}
                  right={<div className="text-[16px] font-bold text-charcoal dark:text-dk-text">{p.mode === 'FREE_CODE' ? 'Free' : inr(p.paidInr)}</div>}
                />
              );
            })}
          </List>
          <ShowMore more={more} onClick={showMore} />
        </>
      )}

      <Sheet open={!!open} onClose={() => setOpenId(null)} title={open ? (open.mode === 'FREE_CODE' ? 'Free with coupon' : inr(open.paidInr)) : ''}
        subtitle={open ? `${open.member?.fullName || 'Removed member'} · ${ago(open.paidAt || open.createdAt)}` : ''}
        lead={open && <Avatar name={open.member?.fullName} email={open.member?.email} size={44} />}>
        {open && (
          <>
            <SheetSection title="Payment">
              <Facts items={[
                ['Status', (STATUS_BADGE[open.status] || [null, open.status])[1]],
                ['Paid', open.mode === 'FREE_CODE' ? 'Nothing (free)' : inr(open.paidInr)],
                ['Their price', inr(open.listInr)],
                open.code && ['Coupon', `${open.code} (−${inr(open.discountInr)})`],
                ['Mode', open.mode ? `${modeLabel(open.mode)}${open.modeDetail ? ` · ${open.modeDetail}` : ''}` : '—'],
                ['Started', fmtDateTime(open.createdAt)],
                ['Paid at', fmtDateTime(open.paidAt)],
              ]} />
            </SheetSection>
            <SheetSection title="Member">
              <Facts items={[['Name', open.member?.fullName || '—'], ['Email', open.member?.email || '—'], open.member?.isLegacyMember && ['Type', 'Legacy member']]} />
            </SheetSection>
            {(open.razorpayPaymentId || open.razorpayOrderId) && (
              <SheetSection title="Razorpay">
                <div className="space-y-2">
                  {[['Payment ID', open.razorpayPaymentId], ['Order ID', open.razorpayOrderId]].filter(([, v]) => v).map(([k, v]) => (
                    <button key={k} type="button" onClick={() => copy(v)}
                      className="w-full flex items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-left border-cream-dark dark:border-dk-border">
                      <span><span className={`block text-[12px] ${muted}`}>{k}</span><span className="font-mono text-[13px] break-all">{v}</span></span>
                      <Copy size={15} className={muted} />
                    </button>
                  ))}
                </div>
              </SheetSection>
            )}
          </>
        )}
      </Sheet>
    </div>
  );
}
