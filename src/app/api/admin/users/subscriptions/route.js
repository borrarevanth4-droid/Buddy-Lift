import prisma from '@/lib/db';
import { requireAdmin } from '@/lib/auth';
import { inviterNames } from '@/lib/admin';
import { handle, json } from '@/lib/http';
import { describeJoin } from '@/lib/joinMethod';
import { membershipSummary } from '@/lib/membership';
import { paymentMode } from '@/lib/adminPayments';

/** Approved members with membership details, how they joined, and activity counts (a fixed number of queries). */
export const GET = handle(async (request) => {
  await requireAdmin(request);
  const users = await prisma.user.findMany({
    where: { isVerified: true, deletedAt: null, NOT: { role: 'ADMIN' } },
    select: { id: true, fullName: true, email: true, isLegacyMember: true, isEliteMember: true, membershipExpiry: true, role: true, isBlocked: true, createdAt: true, passwordHash: true, joinedVia: true, invitedByCode: true, approvedAt: true, membershipPricePaise: true },
    orderBy: { createdAt: 'desc' },
  });
  const ids = users.map((u) => u.id);
  const [posted, applied, achieved, paid, lastPaid, lastStarted] = await Promise.all([
    prisma.job.groupBy({ by: ['postedById'], where: { postedById: { in: ids } }, _count: { _all: true } }),
    prisma.application.groupBy({ by: ['applicantId'], where: { applicantId: { in: ids } }, _count: { _all: true } }),
    prisma.application.groupBy({ by: ['applicantId'], where: { applicantId: { in: ids }, status: 'JOB_ACHIEVED' }, _count: { _all: true } }),
    prisma.payment.groupBy({ by: ['userId'], where: { userId: { in: ids }, status: 'PAID' }, _count: { _all: true }, _sum: { amountPaise: true } }),
    // Each member's latest payment, and their latest payment started but not finished.
    prisma.payment.findMany({ where: { userId: { in: ids }, status: 'PAID' }, orderBy: { paidAt: 'desc' }, distinct: ['userId'], include: { discountCode: { select: { code: true } } } }),
    prisma.payment.findMany({ where: { userId: { in: ids }, status: 'CREATED' }, orderBy: { createdAt: 'desc' }, distinct: ['userId'], select: { userId: true, createdAt: true } }),
  ]);
  const lastPaidBy = new Map(lastPaid.map((p) => [p.userId, p]));
  const lastStartedBy = new Map(lastStarted.map((p) => [p.userId, p]));
  // Who invited whom: members' personal codes, and email invitations with the member who sent them.
  const codes = users.map((u) => u.invitedByCode).filter(Boolean);
  const [memberNames, sentInvites] = await Promise.all([
    inviterNames(codes),
    codes.length ? prisma.invitation.findMany({ where: { code: { in: codes } }, select: { code: true, invitedById: true } }) : [],
  ]);
  const senderIds = [...new Set(sentInvites.map((i) => i.invitedById).filter(Boolean))];
  const senders = senderIds.length ? await prisma.user.findMany({ where: { id: { in: senderIds } }, select: { id: true, fullName: true } }) : [];
  const senderName = new Map(senders.map((u) => [u.id, u.fullName]));
  const invitations = new Map(sentInvites.map((i) => [i.code, { invitedByName: (i.invitedById && senderName.get(i.invitedById)) || null }]));

  const postedBy = new Map(posted.map((r) => [r.postedById, r._count._all]));
  const appliedBy = new Map(applied.map((r) => [r.applicantId, r._count._all]));
  const achievedBy = new Map(achieved.map((r) => [r.applicantId, r._count._all]));
  const paidBy = new Map(paid.map((r) => [r.userId, { paidCount: r._count._all, chargedPaise: r._sum.amountPaise ?? 0 }]));

  return json(
    // passwordHash is only read to tell the admin whether a password was set; it is never returned.
    users.map(({ passwordHash, joinedVia, invitedByCode, membershipPricePaise, ...u }) => {
      const lp = lastPaidBy.get(u.id);
      const started = lastStartedBy.get(u.id);
      return {
      ...u,
      // The price an admin set for this member, or null for the standard price.
      membershipPriceInr: membershipPricePaise == null ? null : membershipPricePaise / 100,
      lastPayment: lp ? { paidAt: lp.paidAt, paidInr: lp.amountPaise / 100, mode: paymentMode(lp), modeDetail: lp.methodDetail, code: lp.discountCode?.code ?? null } : null,
      // Started paying but didn't finish (only when newer than their last payment).
      paymentStartedAt: started && (!lp || started.createdAt > lp.paidAt) ? started.createdAt : null,
      hasPassword: !!passwordHash,
      joinMethod: describeJoin({ joinedVia, invitedByCode, isLegacyMember: u.isLegacyMember }, memberNames, invitations),
      jobsPostedCount: postedBy.get(u.id) ?? 0,
      jobsAppliedCount: appliedBy.get(u.id) ?? 0,
      jobsAchievedCount: achievedBy.get(u.id) ?? 0,
      membership: membershipSummary(u, paidBy.get(u.id)),
      };
    }),
  );
});
