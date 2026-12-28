/**
 * Admin dashboard: who posts the most jobs (overall and per referral type) and how long approvals take.
 * Pure helpers here; the queries are in app/api/admin/dashboard/route.js.
 */

import { referralKind } from '@/utils/referralKind';

// What members see: Direct Referral or Job post (older Portal / Lead posts count as Job posts).
export const REFERRAL_TYPES = ['DIRECT_VOUCHER', 'JOB_POST'];

/** Period choices (days back; null = everything). */
export const DASHBOARD_RANGES = { '7d': 7, '30d': 30, '90d': 90, '1y': 365, all: null };

/** Start of the chosen period, or null for "all time". Unknown keys fall back to 30 days. */
export function rangeStart(key, now = new Date()) {
  const days = Object.hasOwn(DASHBOARD_RANGES, key) ? DASHBOARD_RANGES[key] : 30;
  return days == null ? null : new Date(now.getTime() - days * 86_400_000);
}

/**
 * Ranks by job count, highest first. Ties share a rank (1, 2, 2, 4); among equals the one who posted
 * most recently comes first.
 */
export function withRanks(list) {
  const sorted = [...list].sort((a, b) => b.jobs - a.jobs || new Date(b.lastPostedAt) - new Date(a.lastPostedAt));
  let rank = 0;
  return sorted.map((row, i) => {
    if (i === 0 || row.jobs !== sorted[i - 1].jobs) rank = i + 1;
    return { rank, ...row };
  });
}

/**
 * Turns grouped job rows ({ postedById, referralType, jobs, firstPostedAt, lastPostedAt }) into
 * rankings: overall (with a per-type split) and one ranking per referral type.
 * `people` maps a user id to { fullName, email }.
 */
export function rankPosters(rows, people, limit = 20) {
  const person = (id) => {
    const p = people.get(id);
    return { userId: id, fullName: p?.fullName || 'Former member', email: p?.email || null };
  };
  const later = (a, b) => (!a ? b : !b ? a : new Date(a) > new Date(b) ? a : b);
  const earlier = (a, b) => (!a ? b : !b ? a : new Date(a) < new Date(b) ? a : b);

  const overall = new Map();
  const byType = Object.fromEntries(REFERRAL_TYPES.map(t => [t, []]));
  for (const raw of rows) {
    const r = { ...raw, referralType: referralKind(raw.referralType) };
    const o = overall.get(r.postedById) || {
      ...person(r.postedById), jobs: 0, firstPostedAt: null, lastPostedAt: null,
      byType: Object.fromEntries(REFERRAL_TYPES.map(t => [t, 0])),
    };
    o.jobs += r.jobs;
    o.byType[r.referralType] = (o.byType[r.referralType] || 0) + r.jobs;
    o.firstPostedAt = earlier(o.firstPostedAt, r.firstPostedAt);
    o.lastPostedAt = later(o.lastPostedAt, r.lastPostedAt);
    overall.set(r.postedById, o);
    if (byType[r.referralType]) {
      byType[r.referralType].push({ ...person(r.postedById), jobs: r.jobs, firstPostedAt: r.firstPostedAt, lastPostedAt: r.lastPostedAt });
    }
  }
  return {
    overall: withRanks([...overall.values()]).slice(0, limit),
    byType: Object.fromEntries(Object.entries(byType).map(([t, list]) => [t, withRanks(list).slice(0, limit)])),
  };
}

/** When someone asked to join: when they proved their email, else when the account was created. */
export const requestedAt = (u) => u.emailVerifiedAt || u.createdAt;

/** Whole minutes between two dates, or null when either is missing. */
export function minutesBetween(from, to) {
  if (!from || !to) return null;
  return Math.max(0, Math.round((new Date(to) - new Date(from)) / 60_000));
}

/** One row of the approvals list (approved or still waiting). */
export function toApprovalRow(u, now = new Date()) {
  const asked = requestedAt(u);
  return {
    userId: u.id,
    fullName: u.fullName,
    email: u.email,
    joinedVia: u.joinedVia || null,
    requestedAt: asked,
    approvedAt: u.approvedAt || null,
    // Approved: how long it took. Waiting: how long so far.
    waitMinutes: u.isVerified ? minutesBetween(asked, u.approvedAt) : minutesBetween(asked, now),
  };
}
