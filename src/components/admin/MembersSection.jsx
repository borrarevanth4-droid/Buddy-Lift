'use client';

import { useEffect, useMemo, useState } from 'react';
import { Ban, Copy, Crown, Gift, IndianRupee, RotateCcw, Send, Trash2, Unlock } from 'lucide-react';
import API_BASE_URL from '@/utils/apiConfig';
import { useDialog } from '@/components/DialogProvider';
import { logLabel } from './logLabels';
import PricePicker, { pricePreview, priceBody } from './PricePicker';
import {
  Action, ago, Avatar, Badge, Chips, Empty, Facts, fmtDate, fmtDateTime, inr, List, matches, modeLabel, muted,
  Pills, Row, SearchBox, Sheet, SheetSection, ShowMore, useVisible,
} from './ui';

/** Membership state in one badge + one line. */
export function membershipView(m) {
  const { type, status } = m.membership || {};
  const until = m.membershipExpiry;
  if (status === 'NOT_STARTED') return { badge: <Badge tone="purple">Legacy</Badge>, line: 'Free year starts at first login' };
  if (status === 'UNPAID') {
    return m.paymentStartedAt
      ? { badge: <Badge tone="amber">Payment started</Badge>, line: `Started ${ago(m.paymentStartedAt)}, not finished` }
      : { badge: <Badge tone="amber">Not paid</Badge>, line: m.approvedAt ? `Approved ${ago(m.approvedAt)}` : 'Approved, waiting for payment' };
  }
  if (status === 'EXPIRED') return { badge: <Badge tone="rose">Expired</Badge>, line: `Ended ${fmtDate(until)}` };
  const typeBadge = {
    LEGACY: <Badge tone="purple">Legacy</Badge>,
    PAID: <Badge tone="green">Paid{m.lastPayment ? ` · ${modeLabel(m.lastPayment.mode)}` : ''}</Badge>,
    FREE_CODE: <Badge tone="teal">Free (coupon)</Badge>,
    ADMIN_FREE: <Badge tone="sky">Free (admin)</Badge>,
  }[type] || <Badge>Active</Badge>;
  if (status === 'EXPIRING') {
    const days = Math.max(0, Math.ceil((new Date(until) - Date.now()) / 86_400_000));
    return { badge: typeBadge, line: `Ends in ${days} day${days === 1 ? '' : 's'}`, warn: true };
  }
  return { badge: typeBadge, line: until ? `Until ${fmtDate(until)}` : '' };
}

const FILTERS = [
  ['all', 'All', () => true],
  ['paid', 'Paid', (m) => m.membership?.type === 'PAID' && m.membership?.status !== 'EXPIRED'],
  ['unpaid', 'Not paid', (m) => m.membership?.status === 'UNPAID'],
  ['started', 'Payment started', (m) => !!m.paymentStartedAt && ['UNPAID', 'EXPIRED', 'EXPIRING'].includes(m.membership?.status)],
  ['expiring', 'Ending soon', (m) => m.membership?.status === 'EXPIRING'],
  ['expired', 'Expired', (m) => m.membership?.status === 'EXPIRED'],
  ['legacy', 'Legacy', (m) => m.isLegacyMember],
  ['free', 'Free', (m) => ['FREE_CODE', 'ADMIN_FREE'].includes(m.membership?.type)],
  ['custom', 'Own price', (m) => m.membershipPriceInr != null],
  ['blocked', 'Blocked', (m) => m.isBlocked],
];
const SORTS = {
  newest: (a, b) => new Date(b.createdAt) - new Date(a.createdAt),
  name: (a, b) => (a.fullName || a.email).localeCompare(b.fullName || b.email),
  ending: (a, b) => new Date(a.membershipExpiry || 8.64e15) - new Date(b.membershipExpiry || 8.64e15),
};

const STATUS_BADGE = {
  PAID: <Badge tone="green">Paid</Badge>,
  CREATED: <Badge tone="amber">Not finished</Badge>,
};

export default function MembersSection({ members, removed = [], standardPrice, actions, busy }) {
  const [showRemoved, setShowRemoved] = useState(false);
  const { notify } = useDialog();
  const [filter, setFilter] = useState('all');
  const [sort, setSort] = useState('newest');
  const [q, setQ] = useState('');
  const [openId, setOpenId] = useState(null);
  const [history, setHistory] = useState(null);
  const [logs, setLogs] = useState(null);
  const [editPrice, setEditPrice] = useState(null); // PricePicker value while editing

  const query = q.trim().toLowerCase();
  const counts = useMemo(() => Object.fromEntries(FILTERS.map(([id, , fn]) => [id, members.filter(fn).length])), [members]);
  const list = useMemo(() => {
    const fn = FILTERS.find(([id]) => id === filter)?.[2] || (() => true);
    return members.filter((m) => fn(m) && matches(query, m.fullName, m.email, m.joinMethod?.label, m.lastPayment?.code)).sort(SORTS[sort]);
  }, [members, filter, query, sort]);
  const { shown, more, showMore } = useVisible(list, 30, `${filter}|${query}|${sort}`);

  const open = members.find((m) => m.id === openId) || null;
  useEffect(() => {
    if (!openId) return undefined;
    let live = true;
    setHistory(null);
    setEditPrice(null);
    fetch(`${API_BASE_URL}/api/admin/users/${openId}/payments`, { cache: 'no-store' })
      .then((r) => r.json().then((d) => ({ ok: r.ok, d })))
      .then(({ ok, d }) => { if (live) setHistory(ok ? d.data : []); })
      .catch(() => { if (live) setHistory([]); });
    setLogs(null);
    fetch(`${API_BASE_URL}/api/admin/users/${openId}/logs`, { cache: 'no-store' })
      .then((r) => r.json().then((d) => ({ ok: r.ok, d })))
      .then(({ ok, d }) => { if (live) setLogs(ok ? d.data : []); })
      .catch(() => { if (live) setLogs([]); });
    return () => { live = false; };
  }, [openId]);

  const savePrice = async () => {
    const ok = await actions.setPrice(open.id, priceBody(editPrice, standardPrice).priceInr ?? null);
    if (ok) setEditPrice(null);
  };
  const copy = async (text) => {
    try { await navigator.clipboard.writeText(text); notify('Copied', 'success'); } catch { notify('Could not copy.', 'error'); }
  };

  const view = open ? membershipView(open) : null;
  const isBusy = open && busy.has(open.id);

  return (
    <div className="space-y-3">
      <SearchBox value={q} onChange={setQ} placeholder="Search name, email or coupon" />
      <Chips label="Filter members" value={filter} onChange={setFilter}
        options={FILTERS.map(([id, label]) => ({ id, label, count: counts[id] })).filter((o) => o.id === 'all' || o.count > 0 || o.id === filter)} />
      <div className="flex items-center justify-between gap-2">
        <span className={`text-[13px] ${muted}`}>{list.length} member{list.length === 1 ? '' : 's'}</span>
        <Pills label="Sort" size="sm" fit={false} value={sort} onChange={setSort}
          options={[{ id: 'newest', label: 'Newest' }, { id: 'name', label: 'A–Z' }, { id: 'ending', label: 'Ending first' }]} />
      </div>

      {list.length === 0 ? <Empty>{query ? `Nobody matches "${q.trim()}".` : 'No members in this list.'}</Empty> : (
        <>
          <List>
            {shown.map((m) => {
              const v = membershipView(m);
              return (
                <Row key={m.id} onClick={() => setOpenId(m.id)} dim={m.isBlocked}
                  lead={<Avatar name={m.fullName} email={m.email} />}
                  title={m.fullName || m.email}
                  subtitle={m.fullName ? m.email : 'Has not signed in yet'}
                  meta={<>
                    {v.badge}
                    {m.isBlocked && <Badge tone="rose">Blocked</Badge>}
                    {m.membershipPriceInr != null && <Badge tone="sky">{inr(m.membershipPriceInr)} price</Badge>}
                    {v.line && <span className={`text-[12px] ${v.warn ? 'text-amber-700 dark:text-amber-300' : muted}`}>{v.line}</span>}
                  </>}
                />
              );
            })}
          </List>
          <ShowMore more={more} onClick={showMore} />
        </>
      )}

      {removed.length > 0 && (
        <div className="pt-2">
          <button type="button" onClick={() => setShowRemoved((v) => !v)} aria-expanded={showRemoved} id="removed-members-toggle"
            className={`w-full h-11 rounded-full border text-[14px] font-semibold flex items-center justify-center gap-2 border-cream-dark dark:border-dk-border ${muted}`}>
            <Trash2 size={15} /> Removed members ({removed.length}) {showRemoved ? '▴' : '▾'}
          </button>
          {showRemoved && (
            <div className="mt-2 space-y-2">
              <p className={`text-[12px] px-1 ${muted}`}>Removed members can't sign in and get no emails. Tap one to restore them.</p>
              <List>
                {removed.map((u) => (
                  <Row key={u.id} dim onClick={() => !busy.has(u.id) && actions.restore(u)}
                    lead={<Avatar name={u.fullName} email={u.email} />}
                    title={u.fullName || u.email}
                    subtitle={u.fullName ? u.email : null}
                    meta={<span className={`text-[12px] ${muted}`}>Removed {fmtDate(u.removedAt)}</span>}
                    right={<span className="inline-flex items-center gap-1 text-[13px] font-semibold text-forest"><RotateCcw size={14} />{busy.has(u.id) ? 'Restoring…' : 'Restore'}</span>} />
                ))}
              </List>
            </div>
          )}
        </div>
      )}

      <Sheet open={!!open} onClose={() => setOpenId(null)} title={open?.fullName || open?.email} subtitle={open?.fullName ? open?.email : null}
        lead={open && <Avatar name={open.fullName} email={open.email} size={44} />}>
        {open && (
          <>
            <div className="flex flex-wrap gap-1.5 -mt-2">
              {view.badge}
              {open.isLegacyMember && open.membership?.type !== 'LEGACY' && <Badge tone="purple">Legacy</Badge>}
              {open.isBlocked && <Badge tone="rose">Blocked</Badge>}
              {open.hasPassword === false && <Badge tone="amber">No password yet</Badge>}
            </div>

            <SheetSection title="Membership">
              <Facts items={[
                ['Status', view.line || '—'],
                ['Valid until', open.membershipExpiry ? fmtDate(open.membershipExpiry) : '—'],
                ['Their price', open.membershipPriceInr != null ? `${inr(open.membershipPriceInr)} (own price)` : `${inr(standardPrice)} (standard)`],
                open.lastPayment && ['Last paid', `${open.lastPayment.mode === 'FREE_CODE' ? 'Free' : inr(open.lastPayment.paidInr)} · ${modeLabel(open.lastPayment.mode)} · ${fmtDateTime(open.lastPayment.paidAt)}`],
                open.paymentStartedAt && ['Payment started', `${fmtDateTime(open.paymentStartedAt)}, not finished`],
              ]} />
              {editPrice ? (
                <div className="rounded-2xl border border-cream-dark dark:border-dk-border p-3.5 space-y-3">
                  <PricePicker value={editPrice} onChange={setEditPrice} standard={standardPrice} allowFree={false} />
                  <div className="flex gap-2">
                    <Action onClick={() => setEditPrice(null)} className="px-5">Cancel</Action>
                    <Action tone="primary" className="flex-1" onClick={savePrice} disabled={isBusy || !pricePreview(editPrice, standardPrice).ok}>Save price</Action>
                  </div>
                  <p className={`text-[12px] ${muted}`}>Used for their next payment or renewal.</p>
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-2">
                  <Action icon={IndianRupee} onClick={() => setEditPrice(open.membershipPriceInr != null ? { mode: 'custom', amount: String(open.membershipPriceInr) } : { mode: 'standard', amount: '' })}>Set price</Action>
                  <Action icon={Gift} onClick={() => actions.grantYear(open.id)} disabled={isBusy}>Free year</Action>
                </div>
              )}
            </SheetSection>

            <SheetSection title={`Payments${history ? ` (${history.length})` : ''}`}>
              {history == null ? <p className={`text-[13px] ${muted}`}>Loading…</p> : history.length === 0 ? (
                <p className={`text-[13px] ${muted}`}>No payments yet.</p>
              ) : (
                <ul className="space-y-2">
                  {history.map((p) => (
                    <li key={p.id} className="rounded-2xl border border-cream-dark dark:border-dk-border p-3.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[16px] font-bold text-charcoal dark:text-dk-text">{p.mode === 'FREE_CODE' ? 'Free' : inr(p.paidInr)}</span>
                        {STATUS_BADGE[p.status] || <Badge>{p.status}</Badge>}
                      </div>
                      <div className={`text-[13px] mt-1 ${muted}`}>
                        {p.mode ? `${modeLabel(p.mode)}${p.modeDetail ? ` · ${p.modeDetail}` : ''} · ` : ''}{fmtDateTime(p.paidAt || p.createdAt)}
                      </div>
                      {p.code && <div className="text-[13px] mt-0.5 text-forest">Coupon {p.code} · saved {inr(p.discountInr)} of {inr(p.listInr)}</div>}
                      {p.razorpayPaymentId && (
                        <button type="button" onClick={() => copy(p.razorpayPaymentId)} className={`mt-1 text-[12px] font-mono flex items-center gap-1 ${muted}`}>
                          {p.razorpayPaymentId} <Copy size={11} />
                        </button>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </SheetSection>

            <SheetSection title="Account">
              <Facts items={[
                ['Joined', fmtDateTime(open.createdAt)],
                ['Approved', open.approvedAt ? fmtDateTime(open.approvedAt) : 'Not recorded'],
                ['Joined via', open.joinMethod?.label || '—'],
                ['Jobs posted', open.jobsPostedCount ?? 0],
                ['Applied to', open.jobsAppliedCount ?? 0],
                open.jobsAchievedCount ? ['Got a job', open.jobsAchievedCount] : null,
              ]} />
            </SheetSection>

            <SheetSection title={`Activity${logs ? ` (${logs.length})` : ''}`}>
              {logs == null ? <p className={`text-[13px] ${muted}`}>Loading…</p> : logs.length === 0 ? (
                <p className={`text-[13px] ${muted}`}>Nothing recorded yet. Sign-ins, payments and admin actions show up here from now on.</p>
              ) : (
                <ul className="divide-y divide-cream-dark dark:divide-dk-border rounded-2xl border border-cream-dark dark:border-dk-border">
                  {logs.map((l) => {
                    const [label, tone] = logLabel(l.action);
                    return (
                      <li key={l.id} className="px-3.5 py-2.5">
                        <div className="flex items-baseline justify-between gap-2">
                          <span className={`text-[14px] font-semibold ${tone || 'text-charcoal dark:text-dk-text'}`}>{label}</span>
                          <span className={`text-[12px] shrink-0 ${muted}`}>{fmtDateTime(l.at)}</span>
                        </div>
                        {(l.detail || l.device || l.by) && (
                          <div className={`text-[12px] mt-0.5 ${muted}`}>
                            {[l.detail, l.by && `by ${l.by}`, l.device].filter(Boolean).join(' · ')}
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </SheetSection>

            <SheetSection title="Actions">
              <div className="grid grid-cols-1 gap-2">
                {open.hasPassword === false && !open.isBlocked && (
                  <Action icon={Send} onClick={() => actions.resendSetup(open.id)} disabled={isBusy}>Resend set-password email</Action>
                )}
                <Action icon={Crown} onClick={() => actions.toggleLegacy(open.id)} disabled={isBusy}>{open.isLegacyMember ? 'Remove legacy status' : 'Make legacy member'}</Action>
                <Action tone="warn" icon={open.isBlocked ? Unlock : Ban} onClick={() => actions.toggleBlock(open.id, open.isBlocked)} disabled={isBusy}>
                  {open.isBlocked ? 'Unblock' : 'Block'}
                </Action>
                <Action tone="danger" icon={Trash2} onClick={async () => { if (await actions.remove(open.id)) setOpenId(null); }} disabled={isBusy}>Remove from BuddyLift</Action>
              </div>
            </SheetSection>
          </>
        )}
      </Sheet>
    </div>
  );
}
