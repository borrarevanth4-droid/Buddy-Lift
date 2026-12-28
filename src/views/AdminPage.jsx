import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Activity, Briefcase, Hourglass, IndianRupee, Shield, UserPlus, Users, UserCheck } from 'lucide-react';
import { useDialog } from '@/components/DialogProvider';
import useAutoRefresh from '@/utils/useAutoRefresh';
import API_BASE_URL from '@/utils/apiConfig';
import RequestsSection from '@/components/admin/RequestsSection';
import MembersSection from '@/components/admin/MembersSection';
import InviteSection from '@/components/admin/InviteSection';
import JobsSection from '@/components/admin/JobsSection';
import WorkflowSection from '@/components/admin/WorkflowSection';
import { inr, muted, SectionTabs } from '@/components/admin/ui';

const SECTIONS = [
  { id: 'requests', label: 'Requests', icon: Hourglass },
  { id: 'members', label: 'Members', icon: Users },
  { id: 'jobs', label: 'Jobs', icon: Briefcase },
  { id: 'workflow', label: 'Workflow', icon: Activity },
  { id: 'invite', label: 'Invite', icon: UserPlus },
];

/**
 * Admin, phone first: a summary strip, sticky section tabs, and one list per section. Lists are
 * one line per person; tapping opens everything about them, with the actions, in a sheet.
 */
export default function AdminPage() {
  const { confirm, notify } = useDialog();
  const router = useRouter();
  const [section, setSection] = useState('requests');
  const [metrics, setMetrics] = useState(null);
  const [pending, setPending] = useState([]);
  const [rejected, setRejected] = useState([]);
  const [members, setMembers] = useState([]);
  const [removed, setRemoved] = useState([]);
  const [invitations, setInvitations] = useState([]);
  const [jobs, setJobs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(new Set());

  // The section is kept in the address (#members), so a refresh or the back button lands in the same place.
  useEffect(() => {
    const fromHash = window.location.hash.slice(1);
    if (SECTIONS.some((s) => s.id === fromHash)) setSection(fromHash);
  }, []);
  const go = (id) => {
    setSection(id);
    window.history.replaceState(null, '', `#${id}`);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const load = useCallback(async () => {
    try {
      const get = (path) => fetch(`${API_BASE_URL}${path}`, { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
      const [m, p, r, s, i, x, j] = await Promise.all([
        get('/api/admin/metrics'), get('/api/admin/users/pending'), get('/api/admin/users/pending?status=rejected'),
        get('/api/admin/users/subscriptions'), get('/api/admin/invitations'), get('/api/admin/users/removed'),
        get('/api/admin/jobs'),
      ]);
      if (m) setMetrics(m);
      if (p) setPending(p);
      if (r) setRejected(r);
      if (s) setMembers(s);
      if (i) setInvitations(i);
      if (x) setRemoved(x);
      if (j?.data) setJobs(j.data);
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => { load(); }, [load]);
  useAutoRefresh(load, 20_000); // new requests and payments show up without a refresh

  /** Runs one member action with a busy flag; returns true when it worked. */
  const run = async (id, fn) => {
    if (busy.has(id)) return false;
    setBusy((prev) => new Set(prev).add(id));
    try {
      return await fn();
    } catch {
      notify('Network error. Please check your connection and try again.', 'error');
      return false;
    } finally {
      setBusy((prev) => { const next = new Set(prev); next.delete(id); return next; });
    }
  };
  const call = async (path, method, body) => {
    const res = await fetch(`${API_BASE_URL}${path}`, {
      method, ...(body ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {}),
    });
    return { ok: res.ok, data: await res.json().catch(() => ({})) };
  };
  const nameOf = (id) => {
    const u = [...members, ...pending, ...rejected].find((x) => x.id === id);
    return u?.fullName || u?.email || 'this member';
  };

  const approve = async (user, body, { wasRejected, priceText }) => {
    if (wasRejected && !(await confirm({
      title: `Approve ${user.fullName || user.email}?`,
      message: `You rejected this request earlier. Approving lets them in right away and emails them. ${priceText}`,
      confirmLabel: 'Approve',
    }))) return false;
    return run(user.id, async () => {
      const { ok, data } = await call(`/api/admin/users/${user.id}/approve`, 'PATCH', body);
      if (!ok) { notify(data.message || 'Could not approve.', 'error'); return false; }
      setPending((prev) => prev.filter((u) => u.id !== user.id));
      setRejected((prev) => prev.filter((u) => u.id !== user.id));
      notify(`${user.fullName || 'Member'} approved and emailed. ${priceText}`, 'success');
      load();
      return true;
    });
  };

  const reject = async (user) => {
    if (!(await confirm({
      title: `Reject ${user.fullName || 'this request'}?`,
      message: 'They get an email saying their request wasn\'t accepted. You can still approve them later from Rejected.',
      confirmLabel: 'Reject', tone: 'danger',
    }))) return false;
    return run(user.id, async () => {
      const { ok, data } = await call(`/api/admin/users/${user.id}/reject`, 'DELETE');
      if (!ok) { notify(data.message || 'Could not reject.', 'error'); return false; }
      setPending((prev) => prev.filter((u) => u.id !== user.id));
      setRejected((prev) => [{ ...user, rejectedAt: new Date().toISOString() }, ...prev]);
      notify(`${user.fullName || 'Request'} rejected and emailed.`, 'success');
      return true;
    });
  };

  const memberActions = {
    setPrice: (id, priceInr) => run(id, async () => {
      const { ok, data } = await call(`/api/admin/users/${id}/price`, 'PATCH', { priceInr });
      notify(data.message || (ok ? 'Price saved.' : 'Could not save the price.'), ok ? 'success' : 'error');
      if (ok) setMembers((prev) => prev.map((m) => (m.id === id ? { ...m, membershipPriceInr: data.membershipPriceInr } : m)));
      return ok;
    }),
    grantYear: async (id) => {
      const m = members.find((u) => u.id === id);
      const active = m?.membershipExpiry && new Date(m.membershipExpiry) > new Date();
      if (!(await confirm({
        title: 'Give one free year?',
        message: active
          ? `${nameOf(id)} is active until ${new Date(m.membershipExpiry).toLocaleDateString('en-IN')}. One more year is added on top, free.`
          : `${nameOf(id)} gets one year from today, free. They won't need to pay until it ends.`,
        confirmLabel: 'Give free year',
      }))) return false;
      return run(id, async () => {
        const { ok, data } = await call(`/api/admin/users/${id}/membership`, 'POST', { action: 'grant-year' });
        notify(data.message || (ok ? 'Done.' : 'Could not give the free year.'), ok ? 'success' : 'error');
        if (ok) await load();
        return ok;
      });
    },
    toggleLegacy: async (id) => {
      const making = !members.find((u) => u.id === id)?.isLegacyMember;
      if (!(await confirm({
        title: making ? 'Make legacy member?' : 'Remove legacy status?',
        message: making
          ? `${nameOf(id)} gets a free year: from their first sign-in, or today if they've signed in and have no membership. A membership they already have is kept.`
          : `${nameOf(id)} becomes a normal member. Their current end date doesn't change.`,
        confirmLabel: making ? 'Make legacy' : 'Remove legacy', tone: 'warning',
      }))) return false;
      return run(id, async () => {
        const { ok, data } = await call(`/api/admin/users/${id}/legacy`, 'PATCH');
        notify(data.message || (ok ? 'Done.' : 'Could not change legacy status.'), ok ? 'success' : 'error');
        if (ok) await load();
        return ok;
      });
    },
    toggleBlock: async (id, isBlocked) => {
      if (!isBlocked && !(await confirm({
        title: `Block ${nameOf(id)}?`,
        message: 'They are signed out and can\'t use BuddyLift until you unblock them. Nothing is deleted.',
        confirmLabel: 'Block', tone: 'warning',
      }))) return false;
      return run(id, async () => {
        const { ok, data } = await call(`/api/admin/users/${id}/block`, 'PATCH', { blocked: !isBlocked });
        if (!ok) { notify(data.message || 'Could not update.', 'error'); return false; }
        const now = data.isBlocked ?? !isBlocked;
        setMembers((prev) => prev.map((u) => (u.id === id ? { ...u, isBlocked: now } : u)));
        notify(`${nameOf(id)} ${now ? 'blocked' : 'unblocked'}.`, 'success');
        return true;
      });
    },
    remove: async (id) => {
      if (!(await confirm({
        title: `Remove ${nameOf(id)}?`,
        message: 'They can\'t sign in any more, get no BuddyLift emails, and their jobs are closed. Their applications stay on record.\n\nYou can restore them later from Members → Removed members.',
        confirmLabel: 'Remove', tone: 'danger',
      }))) return false;
      return run(id, async () => {
        const { ok, data } = await call(`/api/admin/users/${id}`, 'DELETE');
        if (!ok) { notify(data.message || 'Could not remove.', 'error'); return false; }
        notify(`${nameOf(id)} removed.`, 'success');
        setMembers((prev) => prev.filter((u) => u.id !== id));
        load();
        return true;
      });
    },
    restore: async (user) => {
      const name = user.fullName || user.email;
      if (!(await confirm({
        title: `Restore ${name}?`,
        message: 'They can sign in again with their email and password, and get BuddyLift emails again. We email them to say so. Their old jobs stay closed.',
        confirmLabel: 'Restore',
      }))) return false;
      return run(user.id, async () => {
        const { ok, data } = await call(`/api/admin/users/${user.id}/restore`, 'POST');
        notify(data.message || (ok ? 'Restored.' : 'Could not restore.'), ok ? 'success' : 'error');
        if (ok) { setRemoved((prev) => prev.filter((u) => u.id !== user.id)); await load(); }
        return ok;
      });
    },
    resendSetup: (id) => run(id, async () => {
      const { ok, data } = await call(`/api/admin/users/${id}/setup-link`, 'POST');
      notify(data.message || (ok ? 'Setup link sent.' : 'Could not send the link.'), ok ? 'success' : 'error');
      return ok;
    }),
  };

  const standardPrice = metrics?.standardPriceInr ?? 3500;
  const tiles = [
    { id: 'requests', label: 'Waiting', value: pending.length, icon: Hourglass, warn: pending.length > 0 },
    { id: 'members', label: 'Members', value: members.length, icon: Users },
    { id: 'members', label: 'Active plans', value: metrics?.activeMemberships ?? '…', icon: UserCheck },
    { id: '/payments', label: 'Collected', value: metrics ? inr(metrics.revenueInr) : '…', icon: IndianRupee },
  ];

  return (
    <div className="max-w-4xl mx-auto">
      <h1 className="font-display font-bold text-xl sm:text-2xl lg:text-3xl flex items-center gap-2.5 text-charcoal dark:text-dk-text">
        <Shield className="text-forest" size={26} /> Admin
      </h1>

      {/* Summary: tap a tile to open its list */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mt-4">
        {tiles.map((t) => (
          <button key={t.label} type="button" onClick={() => (t.id.startsWith('/') ? router.push(t.id) : go(t.id))}
            className="text-left rounded-2xl border p-3.5 bg-white/80 border-cream-dark dark:bg-dk-surface dark:border-dk-border">
            <t.icon size={17} className={t.warn ? 'text-amber-500' : 'text-forest'} />
            <div className="mt-1.5 text-xl font-bold truncate text-charcoal dark:text-dk-text">{t.value}</div>
            <div className={`text-[12px] font-medium ${muted}`}>{t.label}</div>
          </button>
        ))}
      </div>

      <SectionTabs tabs={SECTIONS} value={section} onChange={go} badges={{ requests: pending.length }} />

      <div className="mt-2">
        {loading ? (
          <div className="space-y-2" aria-label="Loading">
            {[0, 1, 2, 3].map((i) => <div key={i} className="h-[68px] rounded-3xl bg-white/60 dark:bg-dk-surface animate-pulse" />)}
          </div>
        ) : section === 'requests' ? (
          <RequestsSection pending={pending} rejected={rejected} standardPrice={standardPrice} onApprove={approve} onReject={reject} busy={busy} />
        ) : section === 'members' ? (
          <MembersSection members={members} removed={removed} standardPrice={standardPrice} actions={memberActions} busy={busy} />
        ) : section === 'jobs' ? (
          <JobsSection jobs={jobs} />
        ) : section === 'workflow' ? (
          <WorkflowSection />
        ) : (
          <InviteSection invitations={invitations} onChanged={load} />
        )}
      </div>
    </div>
  );
}
