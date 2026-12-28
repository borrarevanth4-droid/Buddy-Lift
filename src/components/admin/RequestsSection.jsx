'use client';

import { useMemo, useState } from 'react';
import { CheckCircle, Mail, MailWarning, X } from 'lucide-react';
import AdminSwitches from './AdminSwitches';
import PricePicker, { pricePreview, priceBody } from './PricePicker';
import { Action, ago, Avatar, Badge, Empty, Facts, fmtDateTime, List, matches, Pills, Row, SearchBox, Sheet, SheetSection, ShowMore, useVisible } from './ui';

/**
 * Sign-up requests: waiting (oldest first, so nobody is forgotten) and rejected. Tap a request to see
 * who it is, set what they'll pay, and approve or reject.
 */
export default function RequestsSection({ pending, rejected, standardPrice, onApprove, onReject, busy }) {
  const [tab, setTab] = useState('waiting');
  const [q, setQ] = useState('');
  const [openId, setOpenId] = useState(null);
  const [price, setPrice] = useState({ mode: 'standard', amount: '' });

  const source = tab === 'waiting' ? pending : rejected;
  const query = q.trim().toLowerCase();
  const list = useMemo(() => {
    const rows = source.filter((u) => matches(query, u.fullName, u.email, u.currentCompany, u.invitedByName));
    return tab === 'waiting' ? [...rows].sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt)) : rows;
  }, [source, query, tab]);
  const { shown, more, showMore } = useVisible(list, 30, `${tab}|${query}`);

  const open = [...pending, ...rejected].find((u) => u.id === openId) || null;
  const isRejected = open && rejected.some((u) => u.id === open.id);
  const openSheet = (u) => { setPrice({ mode: 'standard', amount: '' }); setOpenId(u.id); };
  const close = () => setOpenId(null);
  const preview = pricePreview(price, standardPrice);

  const approve = async () => {
    const ok = await onApprove(open, priceBody(price, standardPrice), { wasRejected: isRejected, priceText: preview.text });
    if (ok) close();
  };
  const reject = async () => { if (await onReject(open)) close(); };

  return (
    <div className="space-y-3">
      <AdminSwitches />
      <Pills label="Requests" value={tab} onChange={setTab}
        options={[{ id: 'waiting', label: 'Waiting', count: pending.length }, { id: 'rejected', label: 'Rejected', count: rejected.length }]} />
      <SearchBox value={q} onChange={setQ} placeholder="Search name, email or company" />

      {list.length === 0 ? (
        <Empty>
          {query ? `Nobody matches "${q.trim()}".`
            : tab === 'waiting' ? 'All caught up. Nobody is waiting for approval.'
              : 'No rejected requests. People you reject show up here, and you can still approve them later.'}
        </Empty>
      ) : (
        <>
          <List>
            {shown.map((u) => (
              <Row key={u.id} onClick={() => openSheet(u)}
                lead={<Avatar name={u.fullName} email={u.email} />}
                title={u.fullName || 'No name'}
                subtitle={u.email}
                meta={<>
                  {u.emailVerified ? <Badge tone="green"><Mail size={11} /> Email verified</Badge> : <Badge tone="amber"><MailWarning size={11} /> Email not verified</Badge>}
                  {u.currentCompany && <Badge>{u.currentCompany}</Badge>}
                </>}
                right={<span className="text-[12px] font-medium text-charcoal-muted dark:text-dk-text-muted">{ago(tab === 'waiting' ? u.createdAt : u.rejectedAt)}</span>}
              />
            ))}
          </List>
          <ShowMore more={more} onClick={showMore} />
        </>
      )}

      <Sheet open={!!open} onClose={close} title={open?.fullName || 'No name'} subtitle={open?.email}
        lead={open && <Avatar name={open.fullName} email={open.email} size={44} />}
        footer={open && (
          <div className="flex gap-2">
            {!isRejected && <Action tone="danger" icon={X} onClick={reject} disabled={busy.has(open.id)} className="px-5">Reject</Action>}
            <Action tone="primary" icon={CheckCircle} onClick={approve} disabled={busy.has(open.id) || !preview.ok} className="flex-1">
              {busy.has(open.id) ? 'Approving…' : price.mode === 'free' ? 'Approve free' : `Approve · ${preview.pay != null ? `₹${preview.pay.toLocaleString('en-IN')}` : ''}`}
            </Action>
          </div>
        )}>
        {open && (
          <>
            <SheetSection title="Request">
              <Facts items={[
                ['Requested', `${fmtDateTime(open.createdAt)} (${ago(open.createdAt)})`],
                ['Email', open.emailVerified ? 'Verified' : 'Not verified yet'],
                open.currentCompany && ['Company', open.currentCompany],
                ['Invited by', open.invitedByName],
                isRejected && ['Rejected', fmtDateTime(open.rejectedAt)],
              ]} />
              {!open.emailVerified && (
                <p className="text-[13px] text-amber-700 dark:text-amber-300">They haven't entered the code we emailed yet, so the address isn't proven.</p>
              )}
            </SheetSection>
            <SheetSection title="Membership price">
              <PricePicker value={price} onChange={setPrice} standard={standardPrice} />
              <p className="text-[12px] text-charcoal-muted dark:text-dk-text-muted">Coupons still work on top of their price. You can change it later from their member page.</p>
            </SheetSection>
          </>
        )}
      </Sheet>
    </div>
  );
}
