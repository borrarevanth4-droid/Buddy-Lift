import { referralKind } from '@/utils/referralKind';
import prisma from '@/lib/db';
import { requireAdmin } from '@/lib/auth';
import { handle, json } from '@/lib/http';
import { DASHBOARD_RANGES, rangeStart, rankPosters, toApprovalRow } from '@/lib/adminDashboard';

const MEMBER = { deletedAt: null, NOT: { role: 'ADMIN' } };
const APPROVAL_FIELDS = { id: true, fullName: true, email: true, joinedVia: true, isVerified: true, createdAt: true, emailVerifiedAt: true, approvedAt: true };

/**
 * GET /api/admin/dashboard?range=7d|30d|90d|1y|all
 * Top posters (overall and per referral type) with first/last post times, the latest posts, and
 * approval times (requested → approved), plus who is still waiting.
 */
export const GET = handle(async (request) => {
  await requireAdmin(request);
  const key = new URL(request.url).searchParams.get('range') || '30d';
  const range = Object.hasOwn(DASHBOARD_RANGES, key) ? key : '30d';
  const now = new Date();
  const since = rangeStart(range, now);
  const inRange = since ? { gte: since } : undefined;

  const [grouped, recentJobs, approved, pending, pendingCount] = await Promise.all([
    prisma.job.groupBy({
      by: ['postedById', 'referralType'],
      where: inRange ? { createdAt: inRange } : {},
      _count: { _all: true },
      _min: { createdAt: true },
      _max: { createdAt: true },
    }),
    prisma.job.findMany({
      where: inRange ? { createdAt: inRange } : {},
      orderBy: { createdAt: 'desc' },
      take: 25,
      select: { id: true, title: true, companyName: true, referralType: true, isActive: true, createdAt: true, postedBy: { select: { id: true, fullName: true } } },
    }),
    prisma.user.findMany({
      where: { ...MEMBER, isVerified: true, approvedAt: inRange ? inRange : { not: null } },
      orderBy: { approvedAt: 'desc' },
      select: APPROVAL_FIELDS,
    }),
    prisma.user.findMany({
      where: { ...MEMBER, isVerified: false, rejectedAt: null },
      orderBy: { createdAt: 'asc' },
      take: 50,
      select: APPROVAL_FIELDS,
    }),
    prisma.user.count({ where: { ...MEMBER, isVerified: false, rejectedAt: null } }),
  ]);

  const rows = grouped.map(g => ({
    postedById: g.postedById,
    referralType: referralKind(g.referralType),
    jobs: g._count._all,
    firstPostedAt: g._min.createdAt,
    lastPostedAt: g._max.createdAt,
  }));
  const people = new Map(
    (await prisma.user.findMany({
      where: { id: { in: [...new Set(rows.map(r => r.postedById))] } },
      select: { id: true, fullName: true, email: true },
    })).map(u => [u.id, u]),
  );
  const rankings = rankPosters(rows, people);

  // Approved members: how long it took (only those whose request time is known).
  const allApprovals = approved.map(u => toApprovalRow(u, now));
  const approvals = allApprovals.slice(0, 50);
  const timed = allApprovals.filter(a => a.waitMinutes != null && a.joinedVia !== 'ADMIN_ADDED');
  const avgApprovalMinutes = timed.length ? Math.round(timed.reduce((s, a) => s + a.waitMinutes, 0) / timed.length) : null;

  const typeTotals = { DIRECT_VOUCHER: 0, JOB_POST: 0 };
  for (const r of rows) typeTotals[r.referralType] = (typeTotals[r.referralType] || 0) + r.jobs;

  return json({
    range,
    since,
    summary: {
      jobs: rows.reduce((s, r) => s + r.jobs, 0),
      posters: people.size,
      approved: allApprovals.length,
      pending: pendingCount,
      avgApprovalMinutes,
      typeTotals,
    },
    topPosters: rankings.overall,
    topByType: rankings.byType,
    recentJobs: recentJobs.map(j => ({
      id: j.id,
      title: j.title,
      companyName: j.companyName,
      referralType: j.referralType,
      isActive: j.isActive,
      createdAt: j.createdAt,
      postedBy: j.postedBy ? { userId: j.postedBy.id, fullName: j.postedBy.fullName } : null,
    })),
    approvals,
    pending: pending.map(u => toApprovalRow(u, now)).sort((a, b) => new Date(a.requestedAt) - new Date(b.requestedAt)),
  });
});
