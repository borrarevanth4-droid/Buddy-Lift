/**
 * Admin Workflow analytics: how many times each workflow step happened (lib/events.js), sliced by
 * time, years of experience, location, referral type or who read the data (AI or rules).
 */
import { Prisma } from '@prisma/client';
import prisma from '@/lib/db';
import { STAGES, YEARS_BANDS } from '@/lib/events';

export const PERIODS = { 7: 'day', 30: 'day', 90: 'week', 365: 'month' };

// Fixed SQL per slice: the request only picks a key from this list, never writes SQL.
const SLICES = {
  time: null, // depends on the period
  years: '"yearsBand"',
  location: '"location"',
  // Older Portal / Lead posts count as Job posts.
  referral: `CASE WHEN "referralType" IS NULL THEN 'Not a job step' WHEN "referralType" = 'DIRECT_VOUCHER' THEN 'DIRECT_VOUCHER' ELSE 'JOB_POST' END`,
  source: `COALESCE("source", 'Not a reading step')`,
};
export const SLICE_KEYS = Object.keys(SLICES);

const REFERRAL_LABEL = { DIRECT_VOUCHER: 'Direct Referral', JOB_POST: 'Job post' };
const SOURCE_LABEL = { ai: 'AI', rules: 'Rules (AI off or failed)' };
const MAX_LOCATIONS = 15;

/**
 * { stages: [{ id, label, total }], rows: [{ key, label, counts: { STAGE: n }, total }], by, bucket }
 * days: 7 | 30 | 90 | 365. by: one of SLICE_KEYS.
 */
export async function workflowStats({ days = 30, by = 'time', now = new Date() } = {}) {
  const bucket = PERIODS[days] || 'day';
  const since = new Date(now.getTime() - (PERIODS[days] ? days : 30) * 86_400_000);
  const expr = by === 'time'
    ? `to_char(date_trunc('${bucket}', "createdAt" AT TIME ZONE 'Asia/Kolkata'), 'YYYY-MM-DD')`
    : SLICES[by] || SLICES.years;

  const raw = await prisma.$queryRaw`
    SELECT "stage", ${Prisma.raw(expr)} AS "key", COUNT(*)::int AS "n"
    FROM "workflow_events"
    WHERE "createdAt" >= ${since}
    GROUP BY 1, 2`;

  const rows = new Map();
  const totals = {};
  for (const { stage, key, n } of raw) {
    if (!STAGES[stage]) continue;
    const k = String(key ?? 'Unknown');
    if (!rows.has(k)) rows.set(k, { key: k, counts: {}, total: 0 });
    const row = rows.get(k);
    row.counts[stage] = (row.counts[stage] || 0) + n;
    row.total += n;
    totals[stage] = (totals[stage] || 0) + n;
  }

  let list = [...rows.values()];
  if (by === 'time') list.sort((a, b) => b.key.localeCompare(a.key));
  else if (by === 'years') list.sort((a, b) => YEARS_BANDS.indexOf(a.key) - YEARS_BANDS.indexOf(b.key));
  else list.sort((a, b) => b.total - a.total);

  // Many small cities: the top ones, then "Other".
  if (by === 'location' && list.length > MAX_LOCATIONS) {
    const other = { key: 'Other', counts: {}, total: 0 };
    for (const r of list.slice(MAX_LOCATIONS)) {
      for (const [s, n] of Object.entries(r.counts)) other.counts[s] = (other.counts[s] || 0) + n;
      other.total += r.total;
    }
    list = [...list.slice(0, MAX_LOCATIONS), other];
  }

  const label = (k) => {
    if (by === 'years') return k === 'unknown' ? 'Not known' : `${k} yrs`;
    if (by === 'referral') return REFERRAL_LABEL[k] || k;
    if (by === 'source') return SOURCE_LABEL[k] || k;
    return k;
  };

  return {
    by,
    bucket: by === 'time' ? bucket : null,
    since: since.toISOString(),
    stages: Object.entries(STAGES).map(([id, l]) => ({ id, label: l, total: totals[id] || 0 })),
    rows: list.map((r) => ({ ...r, label: label(r.key) })),
  };
}
