'use client';

import { useMemo, useState } from 'react';
import { Briefcase } from 'lucide-react';
import { ago, Avatar, Badge, Empty, Facts, fmtDateTime, List, matches, muted, Pills, Row, SearchBox, Sheet, SheetSection, ShowMore, useVisible } from './ui';

const STATUS = {
  APPLIED: { label: 'Applied', tone: 'sky' },
  RESUME_SHORTLISTED: { label: 'Shortlisted', tone: 'purple' },
  SELECTED: { label: 'Referred', tone: 'green' },
  REJECTED: { label: 'Not taken forward', tone: 'rose' },
  CLICKED_APPLY: { label: 'Applied on company site', tone: 'gray' },
  JOB_ACHIEVED: { label: 'Got the job', tone: 'green' },
  NOT_SELECTED: { label: 'Not selected', tone: 'rose' },
};
const StatusBadge = ({ status }) => {
  const s = STATUS[status] || { label: status, tone: 'gray' };
  return <Badge tone={s.tone}>{s.label}</Badge>;
};
const nameOf = (p) => p?.name || p?.email || 'Unknown member';
const jobLabel = (j) => (j.company ? `${j.title} at ${j.company}` : j.title);

/**
 * Who posted which referral and when, and who applied to it and when. Two views: by job (newest
 * first, tap for its applicants) and every application (newest first). Search covers job title,
 * company, poster and applicant.
 */
export default function JobsSection({ jobs }) {
  const [tab, setTab] = useState('jobs');
  const [q, setQ] = useState('');
  const [openId, setOpenId] = useState(null);
  const query = q.trim().toLowerCase();

  const applications = useMemo(() => jobs
    .flatMap((j) => j.applications.map((a) => ({ ...a, job: j })))
    .sort((a, b) => new Date(b.appliedAt) - new Date(a.appliedAt)), [jobs]);

  const jobList = useMemo(() => jobs.filter((j) => matches(query, j.title, j.company, j.postedBy?.name, j.postedBy?.email,
    ...j.applications.flatMap((a) => [a.applicant?.name, a.applicant?.email]))), [jobs, query]);
  const appList = useMemo(() => applications.filter((a) => matches(query, a.job.title, a.job.company, a.job.postedBy?.name,
    a.job.postedBy?.email, a.applicant?.name, a.applicant?.email)), [applications, query]);

  const list = tab === 'jobs' ? jobList : appList;
  const { shown, more, showMore } = useVisible(list, 30, `${tab}|${query}`);
  const open = jobs.find((j) => j.id === openId) || null;
  const close = () => setOpenId(null);

  return (
    <div className="space-y-3">
      <Pills label="Jobs" value={tab} onChange={setTab}
        options={[{ id: 'jobs', label: 'Referrals', count: jobs.length }, { id: 'applications', label: 'Applications', count: applications.length }]} />
      <SearchBox value={q} onChange={setQ} placeholder="Search job, company, poster or applicant" />

      {list.length === 0 ? (
        <Empty>
          {query ? `Nothing matches "${q.trim()}".`
            : tab === 'jobs' ? 'No referrals have been posted yet.' : 'Nobody has applied to a referral yet.'}
        </Empty>
      ) : (
        <>
          <List>
            {tab === 'jobs' ? shown.map((j) => (
              <Row key={j.id} onClick={() => setOpenId(j.id)} dim={!j.isActive}
                lead={<span className="w-10 h-10 shrink-0 rounded-full flex items-center justify-center bg-forest/10 text-forest"><Briefcase size={18} /></span>}
                title={jobLabel(j)}
                subtitle={`Posted by ${nameOf(j.postedBy)} · ${fmtDateTime(j.postedAt)}`}
                meta={<>
                  <Badge tone={j.applications.length ? 'teal' : 'gray'}>{j.applications.length} applied</Badge>
                  {!j.isActive && <Badge>Closed</Badge>}
                </>}
                right={<span className={`text-[12px] ${muted}`}>{ago(j.postedAt)}</span>}
              />
            )) : shown.map((a) => (
              <Row key={a.id} onClick={() => setOpenId(a.job.id)}
                lead={<Avatar name={a.applicant?.name} email={a.applicant?.email} />}
                title={nameOf(a.applicant)}
                subtitle={`Applied to ${jobLabel(a.job)} · ${fmtDateTime(a.appliedAt)}`}
                meta={<>
                  <StatusBadge status={a.status} />
                  <span className={`text-[12px] ${muted}`}>Posted by {nameOf(a.job.postedBy)}</span>
                </>}
                right={<span className={`text-[12px] ${muted}`}>{ago(a.appliedAt)}</span>}
              />
            ))}
          </List>
          <ShowMore more={more} onClick={showMore} />
        </>
      )}

      <Sheet open={Boolean(open)} onClose={close} title={open ? open.title : ''} subtitle={open?.company || undefined}
        lead={<span className="w-11 h-11 shrink-0 rounded-full flex items-center justify-center bg-forest/10 text-forest"><Briefcase size={20} /></span>}>
        {open && (
          <>
            <SheetSection title="Referral">
              <Facts items={[
                ['Posted by', <span key="p">{nameOf(open.postedBy)}{open.postedBy?.name && <span className={`block text-[12px] font-normal ${muted}`}>{open.postedBy.email}</span>}</span>],
                ['Posted on', fmtDateTime(open.postedAt)],
                open.location && ['Location', open.location],
                ['Status', open.isActive ? 'Open' : 'Closed'],
                ['Applications', String(open.applications.length)],
              ]} />
            </SheetSection>
            <SheetSection title={`Who applied (${open.applications.length})`}>
              {open.applications.length === 0 ? (
                <p className={`text-[14px] ${muted}`}>Nobody has applied yet.</p>
              ) : (
                <ul className="rounded-2xl border divide-y border-cream-dark divide-cream-dark dark:border-dk-border dark:divide-dk-border">
                  {open.applications.map((a) => (
                    <li key={a.id} className="flex items-start gap-3 px-4 py-3">
                      <Avatar name={a.applicant?.name} email={a.applicant?.email} size={36} />
                      <div className="flex-1 min-w-0">
                        <div className="text-[14px] font-semibold truncate text-charcoal dark:text-dk-text">{nameOf(a.applicant)}</div>
                        {a.applicant?.name && <div className={`text-[12px] truncate ${muted}`}>{a.applicant.email}</div>}
                        <div className="flex flex-wrap items-center gap-1.5 mt-1">
                          <StatusBadge status={a.status} />
                          <span className={`text-[12px] ${muted}`}>Applied {fmtDateTime(a.appliedAt)}</span>
                        </div>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </SheetSection>
          </>
        )}
      </Sheet>
    </div>
  );
}
