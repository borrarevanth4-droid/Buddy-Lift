'use client';

import { useCallback, useEffect, useState } from 'react';
import API_BASE_URL from '@/utils/apiConfig';
import { Avatar, Chips, Empty, fmtDateTime, matches, muted, SearchBox, ShowMore, useVisible } from '@/components/admin/ui';
import { logLabel } from './logLabels';

const FILTERS = [
  { id: 'all', label: 'Everything' },
  { id: 'admin', label: 'Admin actions' },
  { id: 'failed', label: 'Failed sign-ins' },
  { id: 'signins', label: 'Sign-ins' },
  { id: 'payments', label: 'Payments' },
  { id: 'emails', label: 'Emails' },
  { id: 'email-problems', label: 'Email problems' },
  { id: 'errors', label: 'Errors' },
];

// Where each filter's rows come from.
const SOURCE = {
  emails: '/api/admin/system-logs?type=emails',
  'email-problems': '/api/admin/system-logs?type=emails&only=failed',
  errors: '/api/admin/system-logs?type=errors',
};

const EMAIL_STATUS = {
  SENT: ['Sent', 'text-forest'],
  FAILED: ['Failed', 'text-rose-600 dark:text-rose-400'],
  NOT_SENT: ['Not sent', 'text-amber-600 dark:text-amber-400'],
};

const listClass = 'divide-y divide-cream-dark dark:divide-dk-border rounded-2xl border border-cream-dark dark:border-dk-border bg-white/70 dark:bg-dk-surface';

/**
 * Admin → Analytics → Logs: every account's activity (latest 200), every email (sent, failed, or not
 * sent and why) and unexpected server errors (latest 300 each, kept 90 days).
 */
export default function AuditLog() {
  const [filter, setFilter] = useState('all');
  const [rows, setRows] = useState(null);
  const [error, setError] = useState('');
  const [q, setQ] = useState('');

  const load = useCallback(async (f) => {
    setRows(null);
    setError('');
    try {
      const r = await fetch(`${API_BASE_URL}${SOURCE[f] || `/api/admin/logs?filter=${f}`}`, { cache: 'no-store' });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.message || 'Could not load the log.');
      setRows(d.data || []);
    } catch (e) {
      setError(e.message || 'Could not load the log.');
      setRows([]);
    }
  }, []);
  useEffect(() => { load(filter); }, [filter, load]);

  // How full the database is (free plan: 500 MB). Logs clean themselves up; this is a reassurance.
  const [usage, setUsage] = useState(null);
  useEffect(() => {
    fetch(`${API_BASE_URL}/api/admin/system-logs?type=usage`, { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null)).then((d) => d && setUsage(d)).catch(() => {});
  }, []);

  const kind = filter === 'errors' ? 'errors' : SOURCE[filter] ? 'emails' : 'activity';
  const query = q.trim().toLowerCase();
  const list = (rows || []).filter((l) => (
    kind === 'errors' ? matches(query, l.path, l.message, l.method)
      : kind === 'emails' ? matches(query, l.who?.name, l.who?.email, l.kind, l.reason, EMAIL_STATUS[l.status]?.[0])
        : matches(query, l.who.name, l.who.email, l.detail, l.by, logLabel(l.action)[0])
  ));
  const { shown, more, showMore } = useVisible(list, 40, `${filter}|${query}`);

  const placeholder = kind === 'errors' ? 'Search page or error' : kind === 'emails' ? 'Search name, email, type or reason' : 'Search name, email or action';
  const empty = kind === 'errors' ? 'No errors recorded.' : kind === 'emails' ? (filter === 'email-problems' ? 'No email problems recorded.' : 'No emails recorded yet.') : 'Nothing recorded yet.';

  return (
    <div className="space-y-3">
      <SearchBox value={q} onChange={setQ} placeholder={placeholder} />
      <Chips label="Filter log" value={filter} onChange={setFilter} options={FILTERS} />
      {usage && (
        <p className={`text-[12px] px-1 ${muted}`}>
          Database: {usage.usedMb} MB of {usage.limitMb} MB used. Sign-in records are kept 180 days, emails and errors 90 days, admin actions 3 years.
        </p>
      )}
      {kind !== 'activity' && (
        <p className={`text-[12px] px-1 ${muted}`}>
          {kind === 'errors'
            ? 'Unexpected server errors (the member saw "Something went wrong"). Kept for 90 days.'
            : 'Every email BuddyLift sends, or decided not to send and why. Kept for 90 days; codes and links are never stored.'}
        </p>
      )}
      {error && <p role="alert" className="p-4 rounded-2xl bg-rose-500/10 text-rose-600 text-sm">{error}</p>}
      {rows == null ? <p className={`text-[13px] ${muted}`}>Loading…</p> : list.length === 0 ? (
        <Empty>{query ? `Nothing matches "${q.trim()}".` : empty}</Empty>
      ) : (
        <>
          <ul className={listClass}>
            {shown.map((l) => (kind === 'errors' ? <ErrorRow key={l.id} e={l} /> : kind === 'emails' ? <EmailRow key={l.id} e={l} /> : <ActivityRow key={l.id} l={l} />))}
          </ul>
          <ShowMore more={more} onClick={showMore} />
        </>
      )}
    </div>
  );
}

function Header({ title, at, badge }) {
  return (
    <div className="flex items-baseline justify-between gap-2">
      <span className="text-[14px] font-semibold truncate text-charcoal dark:text-dk-text">{title}{badge}</span>
      <span className={`text-[12px] shrink-0 ${muted}`}>{fmtDateTime(at)}</span>
    </div>
  );
}

function ActivityRow({ l }) {
  const [label, tone] = logLabel(l.action);
  return (
    <li className="flex gap-3 px-3.5 py-3">
      <Avatar name={l.who.name} email={l.who.email} size={36} />
      <div className="min-w-0 flex-1">
        <Header title={l.who.name || l.who.email} at={l.at}
          badge={l.who.isAdmin && <span className={`ml-1.5 text-[11px] font-bold ${muted}`}>ADMIN</span>} />
        <div className={`text-[13px] font-semibold ${tone || 'text-charcoal dark:text-dk-text'}`}>{label}</div>
        {(l.detail || l.by || l.device) && (
          <div className={`text-[12px] mt-0.5 ${muted}`}>{[l.detail, l.by && `by ${l.by}`, l.device].filter(Boolean).join(' · ')}</div>
        )}
      </div>
    </li>
  );
}

function EmailRow({ e }) {
  const [label, tone] = EMAIL_STATUS[e.status] || [e.status, ''];
  return (
    <li className="flex gap-3 px-3.5 py-3">
      <Avatar name={e.who?.name} email={e.who?.email} size={36} />
      <div className="min-w-0 flex-1">
        <Header title={e.who?.name || e.who?.email || 'Unknown'} at={e.at} />
        {e.who?.name && <div className={`text-[12px] truncate ${muted}`}>{e.who.email}</div>}
        <div className="text-[13px] mt-0.5">
          <span className={`font-semibold ${tone}`}>{label}</span>
          <span className="text-charcoal dark:text-dk-text"> · {e.kind}</span>
        </div>
        {e.reason && <div className={`text-[12px] mt-0.5 ${muted}`}>{e.reason}</div>}
      </div>
    </li>
  );
}

function ErrorRow({ e }) {
  return (
    <li className="px-3.5 py-3">
      <Header title={<><span className={`text-[11px] font-bold mr-1.5 ${muted}`}>{e.method}</span>{e.path}</>} at={e.at} />
      <div className="text-[12px] mt-1 break-words text-rose-600 dark:text-rose-400">{e.message}</div>
    </li>
  );
}
