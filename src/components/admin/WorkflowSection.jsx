'use client';

import { useEffect, useState } from 'react';
import API_BASE_URL from '@/utils/apiConfig';
import { Chips, Empty, muted, Pills } from './ui';

const PERIODS = [
  { id: 7, label: '7 days' },
  { id: 30, label: '30 days' },
  { id: 90, label: '90 days' },
  { id: 365, label: '12 months' },
];
const SLICES = [
  { id: 'time', label: 'Time' },
  { id: 'years', label: 'Experience' },
  { id: 'location', label: 'Location' },
  { id: 'referral', label: 'Referral type' },
  { id: 'source', label: 'AI / rules' },
];
const BUCKET_LABEL = { day: 'Day', week: 'Week of', month: 'Month' };

// Short column titles for the table (lib/events.js STAGES has the full names).
const SHORT = {
  RESUME_UPLOADED: 'Resumes',
  RESUME_EXTRACTED: 'Resumes read',
  JOB_EXTRACTED: 'Posts read',
  JOB_POSTED: 'Posted',
  MATCH_VIEWED: 'Matches explained',
  APPLIED: 'Applied',
  RESUME_SHORTLISTED: 'Shortlisted',
  SELECTED: 'Forwarded',
  REJECTED: 'Rejected',
  OUTCOME_REPORTED: 'Outcomes',
};

/**
 * Workflow analytics: how often each step of the resume, job, matching, application and referrer
 * workflows happened, sliced by time, years of experience, location, referral type or AI vs rules.
 */
export default function WorkflowSection() {
  const [days, setDays] = useState(30);
  const [by, setBy] = useState('time');
  const [state, setState] = useState({ loading: true, error: '', data: null });

  useEffect(() => {
    const ctrl = new AbortController();
    setState((s) => ({ ...s, loading: true, error: '' }));
    fetch(`${API_BASE_URL}/api/admin/workflow?days=${days}&by=${by}`, { signal: ctrl.signal })
      .then(async (r) => {
        const body = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(body.message || 'Could not load workflow analytics.');
        setState({ loading: false, error: '', data: body });
      })
      .catch((e) => { if (!ctrl.signal.aborted) setState({ loading: false, error: e.message, data: null }); });
    return () => ctrl.abort();
  }, [days, by]);

  const data = state.data;
  const stages = data?.stages || [];
  const max = Math.max(1, ...stages.map((s) => s.total));
  const firstCol = by === 'time' ? BUCKET_LABEL[data?.bucket] || 'When' : SLICES.find((s) => s.id === by)?.label;

  return (
    <div className="space-y-3">
      <Chips label="Period" value={days} onChange={setDays} options={PERIODS} />
      <Pills label="Slice by" value={by} onChange={setBy} options={SLICES} size="sm" fit={false} />

      {state.error && <Empty>{state.error}</Empty>}

      {state.loading && !data ? (
        <div className="h-48 rounded-3xl bg-white/60 dark:bg-dk-surface animate-pulse" />
      ) : data && (
        <>
          {/* Funnel: every step's total in the period */}
          <div className="rounded-3xl border bg-white/80 border-cream-dark dark:bg-dk-surface dark:border-dk-border p-4 space-y-2" id="workflow-funnel">
            <p className="text-[13px] font-semibold">Each step, last {PERIODS.find((p) => p.id === days)?.label}</p>
            {stages.map((s) => (
              <div key={s.id}>
                <div className="flex justify-between text-[12px] mb-0.5">
                  <span>{s.label}</span>
                  <span className="font-semibold tabular-nums">{s.total}</span>
                </div>
                <div className="h-1.5 rounded-full bg-cream-dark dark:bg-gray-800 overflow-hidden">
                  <div className="h-full rounded-full bg-forest dark:bg-emerald-500" style={{ width: `${(s.total / max) * 100}%` }} />
                </div>
              </div>
            ))}
          </div>

          {/* Table: one row per slice */}
          {data.rows.length === 0 ? (
            <Empty>Nothing recorded in this period yet.</Empty>
          ) : (
            <div className="rounded-3xl border bg-white/80 border-cream-dark dark:bg-dk-surface dark:border-dk-border overflow-x-auto">
              <table className="w-full text-[12px]">
                <thead>
                  <tr className={`text-left ${muted}`}>
                    <th className="sticky left-0 bg-white dark:bg-dk-surface px-3 py-2 font-semibold">{firstCol}</th>
                    {stages.map((s) => (
                      <th key={s.id} className="px-2 py-2 font-semibold text-right whitespace-nowrap" title={s.label}>{SHORT[s.id] || s.label}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {data.rows.map((r) => (
                    <tr key={r.key} className="border-t border-cream-dark dark:border-dk-border">
                      <td className="sticky left-0 bg-white dark:bg-dk-surface px-3 py-2 font-medium whitespace-nowrap">{r.label}</td>
                      {stages.map((s) => (
                        <td key={s.id} className={`px-2 py-2 text-right tabular-nums ${r.counts[s.id] ? '' : muted}`}>{r.counts[s.id] || 0}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <p className={`text-[11px] ${muted}`}>
            Experience and location are the member's for resume, match, apply and referrer steps, and the job's for posting steps.
            Counts start from when tracking was added.
          </p>
        </>
      )}
    </div>
  );
}
