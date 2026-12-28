import { useCallback, useEffect, useMemo, useState } from 'react';
import { Copy, Inbox, MessageSquare, Reply, RotateCcw } from 'lucide-react';
import API_BASE_URL from '@/utils/apiConfig';
import useAutoRefresh from '@/utils/useAutoRefresh';
import { useDialog } from '@/components/DialogProvider';
import {
  Action, ago, Avatar, Badge, Chips, Empty, Facts, fmtDateTime, List, matches, muted, Row, SearchBox, SectionTabs,
  Sheet, SheetSection, ShowMore, useVisible,
} from '@/components/admin/ui';

const TABS = [
  { id: 'contact', label: 'Contact us', icon: Inbox },
  { id: 'feedback', label: 'Feedback', icon: MessageSquare },
];

/** Phones and tablets: their mail app handles mailto: links. Computers: Gmail compose in a new tab. */
const isMobileDevice = () =>
  typeof navigator !== 'undefined' &&
  (/Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && /Macintosh/.test(navigator.userAgent)));

/** Opens a reply that's already addressed, with a subject and the original message quoted. */
function openReply({ email, name, subject, message, createdAt }) {
  const quoted = message.split('\n').map((line) => `> ${line}`).join('\n');
  const body = `Hi ${name || 'there'},\n\n\n\n— BuddyLift team\n\nOn ${fmtDateTime(createdAt)}, ${name || email} wrote:\n${quoted}`;
  const su = `Re: ${subject || 'your message to BuddyLift'}`;
  if (isMobileDevice()) {
    window.location.href = `mailto:${encodeURIComponent(email)}?subject=${encodeURIComponent(su)}&body=${encodeURIComponent(body)}`;
    return;
  }
  const params = new URLSearchParams({ view: 'cm', fs: '1', to: email, su, body });
  window.open(`https://mail.google.com/mail/?${params}`, '_blank', 'noopener');
}

const firstLine = (text) => (text || '').replace(/\s+/g, ' ').trim();

/** Admin "Messages": Contact us messages (from anyone) and feedback from members. */
export default function AdminFeedbackPage() {
  const { notify } = useDialog();
  const [tab, setTab] = useState('contact');
  const [contact, setContact] = useState(null);
  const [unread, setUnread] = useState(0);
  const [feedback, setFeedback] = useState(null);
  const [filter, setFilter] = useState('all');
  const [q, setQ] = useState('');
  const [openId, setOpenId] = useState(null);

  useEffect(() => { if (window.location.hash === '#feedback') setTab('feedback'); }, []);
  const go = (id) => { setTab(id); setQ(''); setFilter('all'); setOpenId(null); window.history.replaceState(null, '', `#${id}`); };

  const load = useCallback(async () => {
    const [c, f] = await Promise.all([
      fetch(`${API_BASE_URL}/api/admin/contact`, { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null)).catch(() => null),
      fetch(`${API_BASE_URL}/api/admin/feedback`, { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null)).catch(() => null),
    ]);
    if (c) { setContact(c.data || []); setUnread(c.unread || 0); }
    if (f) setFeedback(f);
  }, []);
  useEffect(() => { load(); }, [load]);
  useAutoRefresh(load, 30_000);

  const setRead = async (m, read, quiet = false) => {
    setContact((list) => list.map((x) => (x.id === m.id ? { ...x, isRead: read } : x)));
    setUnread((n) => Math.max(0, n + (read ? -1 : 1)));
    try {
      const res = await fetch(`${API_BASE_URL}/api/admin/contact/${m.id}`, {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ read }),
      });
      if (!res.ok) throw new Error();
      if (!quiet) notify(read ? 'Marked as read.' : 'Marked as unread.', 'success');
    } catch {
      setContact((list) => list.map((x) => (x.id === m.id ? { ...x, isRead: !read } : x)));
      setUnread((n) => Math.max(0, n + (read ? 1 : -1)));
      notify('Could not update the message.', 'error');
    }
  };
  const copy = async (text) => {
    try { await navigator.clipboard.writeText(text); notify(`Copied ${text}`, 'success'); } catch { notify('Could not copy.', 'error'); }
  };

  // One shape for both kinds, so the list and the sheet are the same.
  const items = useMemo(() => (tab === 'contact'
    ? (contact || []).map((m) => ({ ...m, kind: 'contact', subject: null }))
    : (feedback || []).map((f) => ({ id: f.id, kind: 'feedback', name: f.user?.fullName || 'Member', email: f.user?.email, subject: f.subject, message: f.message, createdAt: f.createdAt, isRead: true, isMember: true }))
  ), [tab, contact, feedback]);

  const query = q.trim().toLowerCase();
  const list = useMemo(() => items.filter((m) => {
    if (filter === 'unread' && m.isRead) return false;
    if (filter === 'members' && !m.isMember) return false;
    if (filter === 'visitors' && m.isMember) return false;
    return matches(query, m.name, m.email, m.subject, m.message);
  }), [items, filter, query]);
  const { shown, more, showMore } = useVisible(list, 30, `${tab}|${filter}|${query}`);

  const open = items.find((m) => m.id === openId) || null;
  const openItem = (m) => {
    setOpenId(m.id);
    if (m.kind === 'contact' && !m.isRead) setRead(m, true, true); // opening it counts as reading it
  };
  const loading = tab === 'contact' ? contact == null : feedback == null;

  return (
    <div className="max-w-4xl mx-auto">
      <h1 className="font-display font-bold text-xl sm:text-2xl lg:text-3xl flex items-center gap-2.5 text-charcoal dark:text-dk-text">
        <MessageSquare className="text-forest" size={26} /> Messages
      </h1>
      <SectionTabs tabs={TABS} value={tab} onChange={go} badges={{ contact: unread }} counts={{ feedback: feedback?.length }} />

      <div className="mt-2 space-y-3">
        <SearchBox value={q} onChange={setQ} placeholder={tab === 'contact' ? 'Search name, email or message' : 'Search member, subject or message'} />
        {tab === 'contact' && (
          <Chips label="Filter messages" value={filter} onChange={setFilter} options={[
            { id: 'all', label: 'All', count: contact?.length ?? 0 },
            { id: 'unread', label: 'Unread', count: unread },
            { id: 'members', label: 'Members', count: (contact || []).filter((m) => m.isMember).length },
            { id: 'visitors', label: 'Visitors', count: (contact || []).filter((m) => !m.isMember).length },
          ]} />
        )}

        {loading ? (
          <div className="space-y-2" aria-label="Loading">
            {[0, 1, 2].map((i) => <div key={i} className="h-[68px] rounded-3xl bg-white/60 dark:bg-dk-surface animate-pulse" />)}
          </div>
        ) : list.length === 0 ? (
          <Empty>{query || filter !== 'all' ? 'No messages match.' : tab === 'contact' ? 'No contact messages yet.' : 'No feedback yet.'}</Empty>
        ) : (
          <>
            <List>
              {shown.map((m) => (
                <Row key={m.id} onClick={() => openItem(m)}
                  lead={<span className="relative shrink-0"><Avatar name={m.name} email={m.email} />
                    {!m.isRead && <span className="absolute -top-0.5 -right-0.5 w-3 h-3 rounded-full bg-rose ring-2 ring-white dark:ring-dk-surface" aria-label="Unread" />}</span>}
                  title={<span className={m.isRead ? '' : 'font-bold'}>{m.subject || m.name}</span>}
                  subtitle={firstLine(m.message)}
                  meta={m.kind === 'feedback'
                    ? <span className={`text-[12px] ${muted}`}>{m.name}</span>
                    : <Badge tone={m.isMember ? 'teal' : 'amber'}>{m.isMember ? 'Member' : 'Visitor'}</Badge>}
                  right={<span className={`text-[12px] font-medium ${m.isRead ? muted : 'text-forest'}`}>{ago(m.createdAt)}</span>}
                />
              ))}
            </List>
            <ShowMore more={more} onClick={showMore} />
          </>
        )}
      </div>

      <Sheet open={!!open} onClose={() => setOpenId(null)} title={open?.subject || open?.name}
        subtitle={open ? `${open.subject ? `${open.name} · ` : ''}${open.email || ''}` : ''}
        lead={open && <Avatar name={open.name} email={open.email} size={44} />}
        footer={open && open.email && (
          <div className="flex gap-2">
            <Action icon={Copy} onClick={() => copy(open.email)} className="px-5">Copy</Action>
            <Action tone="primary" icon={Reply} onClick={() => openReply(open)} className="flex-1">Reply by email</Action>
          </div>
        )}>
        {open && (
          <>
            <SheetSection title="Message">
              <p className="text-[15px] leading-relaxed whitespace-pre-line break-words text-charcoal dark:text-dk-text">{open.message}</p>
            </SheetSection>
            <SheetSection title="Details">
              <Facts items={[
                ['From', open.name],
                ['Email', open.email || '—'],
                ['Sent', `${fmtDateTime(open.createdAt)} (${ago(open.createdAt)})`],
                open.kind === 'contact' && ['Who', open.isMember ? 'Member (signed in)' : 'Visitor (login page)'],
              ]} />
            </SheetSection>
            {open.kind === 'contact' && open.isRead && (
              <Action icon={RotateCcw} className="w-full" onClick={() => { setRead(open, false); setOpenId(null); }}>Mark as unread</Action>
            )}
          </>
        )}
      </Sheet>
    </div>
  );
}
