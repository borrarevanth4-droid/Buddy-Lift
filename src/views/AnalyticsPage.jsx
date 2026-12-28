import { useCallback, useEffect, useMemo, useState } from 'react';
import { m as motion } from 'framer-motion';
import {
  BarChart3, Briefcase, ScrollText, CheckCircle, Clock, Handshake, Hourglass, LayoutGrid, Link2, Timer, Trophy, UserCheck, Users,
} from 'lucide-react';
import API_BASE_URL from '@/utils/apiConfig';
import { referralKind } from '@/utils/referralKind';
import useAutoRefresh from '@/utils/useAutoRefresh';
import {
  ago, Avatar, Badge, Chips, Empty, Facts, fmtDateTime, List, matches, muted, Pills, Row, SearchBox, SectionTabs,
  Sheet, SheetSection, ShowMore, useVisible,
} from '@/components/admin/ui';
import AuditLog from '@/components/admin/AuditLog';

const TABS = [
  { id: 'overview', label: 'Overview', icon: LayoutGrid },
  { id: 'ranking', label: 'Ranking', icon: Trophy },
  { id: 'approvals', label: 'Approvals', icon: UserCheck },
  { id: 'members', label: 'Members', icon: Users },
  { id: 'logs', label: 'Logs', icon: ScrollText },
];
const RANGES = [{ id: '7d', label: '7d' }, { id: '30d', label: '30d' }, { id: '90d', label: '90d' }, { id: '1y', label: '1y' }, { id: 'all', label: 'All' }];
const TYPES = {
  DIRECT_VOUCHER: { label: 'Direct Referral', short: 'Direct Referral', icon: Handshake },
  JOB_POST: { label: 'Job post', short: 'Job post', icon: Link2 },
};
/** Older Portal / Lead posts show as a Job post. */
const typeOf = (t) => TYPES[referralKind(t)];

/** 45 min · 3h 20m · 2d 4h */
function duration(min) {
  if (min == null) return '—';
  if (min < 60) return `${min} min`;
  if (min < 1440) return `${Math.floor(min / 60)}h ${min % 60}m`;
  return `${Math.floor(min / 1440)}d ${Math.floor((min % 1440) / 60)}h`;
}

const RANK_STYLE = ['bg-amber-400 text-white', 'bg-slate-300 text-slate-800', 'bg-orange-300 text-orange-900'];
function Rank({ n }) {
  return (
    <span className={`w-10 h-10 shrink-0 rounded-full flex items-center justify-center text-[15px] font-bold ${
      RANK_STYLE[n - 1] || 'bg-cream-dark text-charcoal-muted dark:bg-dk-surface-2 dark:text-dk-text-muted'
    }`}>{n}</span>
  );
}

function Tile({ icon: Icon, label, value, warn, onClick }) {
  const Tag = onClick ? 'button' : 'div';
  return (
    <Tag type={onClick ? 'button' : undefined} onClick={onClick}
      className="text-left rounded-2xl border p-3.5 bg-white/80 border-cream-dark dark:bg-dk-surface dark:border-dk-border">
      <Icon size={17} className={warn ? 'text-amber-500' : 'text-forest'} />
      <div className="mt-1.5 text-xl font-bold truncate text-charcoal dark:text-dk-text">{value}</div>
      <div className={`text-[12px] font-medium ${muted}`}>{label}</div>
    </Tag>
  );
}

function Card({ title, children }) {
  return (
    <section className="space-y-2.5">
      <h2 className={`text-[12px] font-bold uppercase tracking-wide ${muted}`}>{title}</h2>
      {children}
    </section>
  );
}

/** Admin analytics, phone first: who posts, how fast approvals are, and how active each member is. */
export default function AnalyticsPage() {
  const [tab, setTab] = useState('overview');
  const [range, setRange] = useState('30d');
  const [dash, setDash] = useState(null);
  const [totals, setTotals] = useState(null);
  const [members, setMembers] = useState(null);
  const [error, setError] = useState('');
  const [typeTab, setTypeTab] = useState('ALL');
  const [approvalTab, setApprovalTab] = useState('approved');
  const [memberSort, setMemberSort] = useState('posted');
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(null); // { kind: 'poster' | 'member', id }

  useEffect(() => {
    const h = window.location.hash.slice(1);
    if (TABS.some((t) => t.id === h)) setTab(h);
  }, []);
  const go = (id) => { setTab(id); setQ(''); window.history.replaceState(null, '', `#${id}`); window.scrollTo({ top: 0, behavior: 'smooth' }); };

  const loadDash = useCallback(async () => {
    try {
      const res = await fetch(`${API_BASE_URL}/api/admin/dashboard?range=${range}`, { cache: 'no-store' });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.message || 'Could not load analytics.');
      setDash(body);
      setError('');
    } catch (e) { setError(e.message); }
  }, [range]);
  const loadRest = useCallback(async () => {
    const get = (p) => fetch(`${API_BASE_URL}${p}`, { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
    const [a, m] = await Promise.all([get('/api/admin/analytics'), get('/api/admin/users/subscriptions')]);
    if (a) setTotals(a);
    if (m) setMembers(m);
  }, []);
  useEffect(() => { loadDash(); }, [loadDash]);
  useEffect(() => { loadRest(); }, [loadRest]);
  useAutoRefresh(useCallback(() => { loadDash(); loadRest(); }, [loadDash, loadRest]), 60_000);

  const s = dash?.summary;
  const posters = dash ? (typeTab === 'ALL' ? dash.topPosters : dash.topByType[typeTab] || []) : [];
  const approvals = dash ? (approvalTab === 'approved' ? dash.approvals : dash.pending) : [];

  const query = q.trim().toLowerCase();
  const memberList = useMemo(() => {
    const sorts = {
      posted: (a, b) => (b.jobsPostedCount || 0) - (a.jobsPostedCount || 0),
      applied: (a, b) => (b.jobsAppliedCount || 0) - (a.jobsAppliedCount || 0),
      hired: (a, b) => (b.jobsAchievedCount || 0) - (a.jobsAchievedCount || 0),
      newest: (a, b) => new Date(b.createdAt) - new Date(a.createdAt),
    };
    return (members || []).filter((m) => matches(query, m.fullName, m.email)).sort(sorts[memberSort]);
  }, [members, query, memberSort]);
  const { shown: shownMembers, more, showMore } = useVisible(memberList, 30, `${query}|${memberSort}`);

  const openPoster = open?.kind === 'poster' ? posters.find((p) => p.userId === open.id) : null;
  const openMember = open?.kind === 'member' ? (members || []).find((m) => m.id === open.id) : null;
  const memberPosts = openMember || openPoster ? (dash?.recentJobs || []).filter((j) => j.postedBy?.userId === (openMember?.id || openPoster?.userId)) : [];

  // The period applies to Overview, Ranking and Approvals; Members is all time.
  const periodBar = tab !== 'members' && tab !== 'logs' && (
    <div className="flex items-center justify-between gap-3">
      <span className={`text-[13px] font-medium ${muted}`}>Period</span>
      <Pills label="Period" size="sm" fit={false} value={range} onChange={setRange} options={RANGES} />
    </div>
  );

  return (
    <div className="max-w-4xl mx-auto">
      <h1 className="font-display font-bold text-xl sm:text-2xl lg:text-3xl flex items-center gap-2.5 text-charcoal dark:text-dk-text">
        <BarChart3 className="text-forest" size={26} /> Analytics
      </h1>
      <SectionTabs tabs={TABS} value={tab} onChange={go} badges={{ approvals: s?.pending || 0 }} />

      <div className="mt-2 space-y-4">
        {periodBar}
        {error && !dash && tab !== 'members' && tab !== 'logs' && <p role="alert" className="p-4 rounded-2xl bg-rose-500/10 text-rose-600 text-sm">{error}</p>}

        {/* ── Overview ── */}
        {tab === 'overview' && (
          !dash ? <Skeleton /> : (
            <>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                <Tile icon={Briefcase} label="Jobs posted" value={s.jobs} onClick={() => go('ranking')} />
                <Tile icon={Users} label="Members posting" value={s.posters} onClick={() => go('ranking')} />
                <Tile icon={UserCheck} label="Approved" value={s.approved} onClick={() => go('approvals')} />
                <Tile icon={Hourglass} label="Waiting approval" value={s.pending} warn={s.pending > 0} onClick={() => { setApprovalTab('pending'); go('approvals'); }} />
                <Tile icon={Timer} label="Avg approval time" value={duration(s.avgApprovalMinutes)} />
                <Tile icon={CheckCircle} label="Members hired (all time)" value={totals?.usersAchievedJob ?? '…'} onClick={() => { setMemberSort('hired'); go('members'); }} />
              </div>

              <Card title="Jobs by referral type">
                <div className="rounded-2xl border p-4 space-y-3 bg-white/80 border-cream-dark dark:bg-dk-surface dark:border-dk-border">
                  {Object.entries(TYPES).map(([id, t]) => {
                    const n = s.typeTotals[id] || 0;
                    const pct = s.jobs ? Math.round((n / s.jobs) * 100) : 0;
                    return (
                      <div key={id}>
                        <div className="flex items-center justify-between text-[14px]">
                          <span className="flex items-center gap-2 font-semibold text-charcoal dark:text-dk-text"><t.icon size={15} className="text-forest" /> {t.label}</span>
                          <span className="font-bold">{n} <span className={`font-normal text-[12px] ${muted}`}>({pct}%)</span></span>
                        </div>
                        <div className="mt-1.5 h-2 rounded-full bg-cream-dark dark:bg-dk-surface-2 overflow-hidden">
                          <motion.div className="h-full rounded-full gradient-forest" initial={{ width: 0 }} animate={{ width: `${pct}%` }} transition={{ duration: 0.5 }} />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </Card>

              <Card title="All time">
                <div className="grid grid-cols-3 gap-2">
                  {[['Total jobs', totals?.totalJobs], ['Active jobs', totals?.activeJobs], ['Members applied', totals?.totalApplicants]].map(([k, v]) => (
                    <div key={k} className="rounded-2xl border p-3 bg-white/80 border-cream-dark dark:bg-dk-surface dark:border-dk-border">
                      <div className="text-lg font-bold">{v ?? '…'}</div>
                      <div className={`text-[11px] font-medium ${muted}`}>{k}</div>
                    </div>
                  ))}
                </div>
              </Card>

              <Card title="Latest posts">
                {dash.recentJobs.length === 0 ? <Empty>No jobs posted in this period.</Empty> : (
                  <List>
                    {dash.recentJobs.slice(0, 10).map((j) => {
                      const T = typeOf(j.referralType);
                      return (
                        <li key={j.id} className="flex items-center gap-3 px-4 py-3 min-h-[64px]">
                          <span className="w-10 h-10 shrink-0 rounded-full flex items-center justify-center bg-forest/10 text-forest">{T && <T.icon size={17} />}</span>
                          <div className="flex-1 min-w-0">
                            <div className="text-[15px] font-semibold truncate">{j.title}</div>
                            <div className={`text-[13px] truncate ${muted}`}>{[j.companyName, j.postedBy?.fullName || 'Former member'].filter(Boolean).join(' · ')}</div>
                          </div>
                          <div className="text-right shrink-0">
                            <div className={`text-[12px] ${muted}`}>{ago(j.createdAt)}</div>
                            {!j.isActive && <Badge>Closed</Badge>}
                          </div>
                        </li>
                      );
                    })}
                  </List>
                )}
              </Card>
            </>
          )
        )}

        {/* ── Ranking ── */}
        {tab === 'ranking' && (
          !dash ? <Skeleton /> : (
            <>
              <Pills label="Referral type" value={typeTab} onChange={setTypeTab}
                options={[{ id: 'ALL', label: 'All' }, ...Object.entries(TYPES).map(([id, t]) => ({ id, label: t.short, count: s.typeTotals[id] || 0 }))]} />
              {posters.length === 0 ? <Empty>No jobs posted in this period.</Empty> : (
                <List>
                  {posters.map((p) => (
                    <Row key={p.userId} onClick={() => setOpen({ kind: 'poster', id: p.userId })}
                      lead={<Rank n={p.rank} />}
                      title={p.fullName}
                      subtitle={`Last posted ${ago(p.lastPostedAt)}`}
                      meta={typeTab === 'ALL' && p.byType ? Object.entries(TYPES).filter(([id]) => p.byType[id]).map(([id, t]) => <Badge key={id}>{t.short} {p.byType[id]}</Badge>) : null}
                      right={<div><div className="text-xl font-bold text-forest leading-none">{p.jobs}</div><div className={`text-[11px] mt-1 ${muted}`}>{p.jobs === 1 ? 'job' : 'jobs'}</div></div>}
                    />
                  ))}
                </List>
              )}
            </>
          )
        )}

        {/* ── Approvals ── */}
        {tab === 'approvals' && (
          !dash ? <Skeleton /> : (
            <>
              <div className="grid grid-cols-3 gap-2">
                <Tile icon={UserCheck} label="Approved" value={s.approved} />
                <Tile icon={Hourglass} label="Waiting" value={s.pending} warn={s.pending > 0} />
                <Tile icon={Timer} label="Avg time" value={duration(s.avgApprovalMinutes)} />
              </div>
              <Pills label="Approvals" value={approvalTab} onChange={setApprovalTab}
                options={[{ id: 'approved', label: 'Approved', count: s.approved }, { id: 'pending', label: 'Waiting', count: s.pending }]} />
              {approvals.length === 0 ? (
                <Empty>{approvalTab === 'approved' ? 'No approvals recorded in this period.' : 'Nobody is waiting for approval.'}</Empty>
              ) : (
                <List>
                  {approvals.map((a) => {
                    const adminAdded = a.joinedVia === 'ADMIN_ADDED';
                    const slow = approvalTab === 'pending' && a.waitMinutes > 2 * 1440;
                    return (
                      <li key={a.userId} className="flex items-start gap-3 px-4 py-3">
                        <Avatar name={a.fullName} email={a.email} />
                        <div className="flex-1 min-w-0">
                          <div className="text-[15px] font-semibold truncate">{a.fullName}</div>
                          <div className={`text-[13px] truncate ${muted}`}>{a.email}</div>
                          <div className={`text-[12px] mt-1 ${muted}`}>
                            {adminAdded ? <>Added by admin · {fmtDateTime(a.approvedAt)}</> : (
                              <>
                                <div>Requested {fmtDateTime(a.requestedAt)}</div>
                                {approvalTab === 'approved' && <div>Approved {fmtDateTime(a.approvedAt)}</div>}
                              </>
                            )}
                          </div>
                        </div>
                        {!adminAdded && (
                          <span className={`shrink-0 text-[13px] font-bold ${slow ? 'text-amber-600 dark:text-amber-400' : 'text-forest'}`}>
                            {approvalTab === 'approved' ? `Took ${duration(a.waitMinutes)}` : duration(a.waitMinutes)}
                          </span>
                        )}
                      </li>
                    );
                  })}
                </List>
              )}
              {approvalTab === 'approved' && <p className={`text-[12px] ${muted}`}>Approvals made before approval times were recorded aren't listed.</p>}
            </>
          )
        )}

        {/* ── Members (all time) ── */}
        {tab === 'logs' && <AuditLog />}

        {tab === 'members' && (
          <>
            <SearchBox value={q} onChange={setQ} placeholder="Search name or email" />
            <Chips label="Sort members" value={memberSort} onChange={setMemberSort} options={[
              { id: 'posted', label: 'Most posted' }, { id: 'applied', label: 'Most applied' }, { id: 'hired', label: 'Got a job' }, { id: 'newest', label: 'Newest' },
            ]} />
            {!members ? <Skeleton /> : memberList.length === 0 ? <Empty>{query ? `Nobody matches "${q.trim()}".` : 'No members yet.'}</Empty> : (
              <>
                <List>
                  {shownMembers.map((m) => (
                    <Row key={m.id} onClick={() => setOpen({ kind: 'member', id: m.id })}
                      lead={<Avatar name={m.fullName} email={m.email} />}
                      title={m.fullName || m.email}
                      subtitle={m.fullName ? m.email : 'Has not signed in yet'}
                      right={
                        <div className="flex gap-3 text-center">
                          {[['Posted', m.jobsPostedCount], ['Applied', m.jobsAppliedCount], ['Hired', m.jobsAchievedCount]].map(([k, v]) => (
                            <div key={k} className="w-11">
                              <div className={`text-[15px] font-bold ${v ? 'text-charcoal dark:text-dk-text' : muted}`}>{v || 0}</div>
                              <div className={`text-[10px] ${muted}`}>{k}</div>
                            </div>
                          ))}
                        </div>
                      }
                    />
                  ))}
                </List>
                <ShowMore more={more} onClick={showMore} />
              </>
            )}
          </>
        )}
      </div>

      <Sheet open={!!(openPoster || openMember)} onClose={() => setOpen(null)}
        title={openPoster?.fullName || openMember?.fullName || openMember?.email}
        subtitle={openPoster?.email || openMember?.email}
        lead={(openPoster || openMember) && <Avatar name={openPoster?.fullName || openMember?.fullName} email={openPoster?.email || openMember?.email} size={44} />}>
        {openPoster && (
          <SheetSection title={`In this period${openPoster.rank ? ` · rank #${openPoster.rank}` : ''}`}>
            <Facts items={[
              ['Jobs posted', openPoster.jobs],
              ...(openPoster.byType ? Object.entries(TYPES).map(([id, t]) => [t.label, openPoster.byType[id] || 0]) : []),
              ['First post', fmtDateTime(openPoster.firstPostedAt)],
              ['Last post', fmtDateTime(openPoster.lastPostedAt)],
            ]} />
          </SheetSection>
        )}
        {openMember && (
          <SheetSection title="All time">
            <Facts items={[
              ['Jobs posted', openMember.jobsPostedCount || 0],
              ['Applied to', openMember.jobsAppliedCount || 0],
              ['Got a job', openMember.jobsAchievedCount || 0],
              ['Joined', fmtDateTime(openMember.createdAt)],
              ['Approved', openMember.approvedAt ? fmtDateTime(openMember.approvedAt) : 'Not recorded'],
              ['Joined via', openMember.joinMethod?.label || '—'],
            ]} />
          </SheetSection>
        )}
        {memberPosts.length > 0 && (
          <SheetSection title="Recent posts">
            <ul className="space-y-2">
              {memberPosts.map((j) => (
                <li key={j.id} className="rounded-2xl border px-4 py-3 border-cream-dark dark:border-dk-border">
                  <div className="text-[14px] font-semibold">{j.title} {j.companyName && <span className={`font-normal ${muted}`}>at {j.companyName}</span>}</div>
                  <div className={`text-[12px] mt-0.5 flex items-center gap-1 ${muted}`}><Clock size={11} /> {typeOf(j.referralType)?.label} · {fmtDateTime(j.createdAt)}</div>
                </li>
              ))}
            </ul>
          </SheetSection>
        )}
      </Sheet>
    </div>
  );
}

function Skeleton() {
  return (
    <div className="space-y-2" aria-label="Loading">
      {[0, 1, 2].map((i) => <div key={i} className="h-[68px] rounded-3xl bg-white/60 dark:bg-dk-surface animate-pulse" />)}
    </div>
  );
}
