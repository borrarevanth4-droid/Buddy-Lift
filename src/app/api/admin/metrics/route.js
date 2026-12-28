import prisma from '@/lib/db';
import { requireAdmin } from '@/lib/auth';
import { handle, json } from '@/lib/http';
import { membershipPricePaise } from '@/lib/razorpay';

export const GET = handle(async (request) => {
  await requireAdmin(request);
  const live = { deletedAt: null, NOT: { role: 'ADMIN' } };
  const [totalMembers, pendingApprovals, totalJobs, activeJobs, totalApplications, activeMembers, revenue] = await Promise.all([
    prisma.user.count({ where: { ...live, isVerified: true } }),
    prisma.user.count({ where: { ...live, isVerified: false, rejectedAt: null } }),
    prisma.job.count(),
    prisma.job.count({ where: { isActive: true } }),
    prisma.application.count(),
    prisma.user.count({ where: { ...live, isVerified: true, membershipExpiry: { gt: new Date() } } }),
    prisma.payment.aggregate({ where: { status: 'PAID' }, _sum: { amountPaise: true } }),
  ]);
  return json({
    totalUsers: totalMembers + pendingApprovals,
    totalMembers,
    totalJobs,
    totalApplications,
    pendingUsers: pendingApprovals,
    pendingApprovals,
    activeJobs,
    activeMemberships: activeMembers,
    revenueInr: (revenue._sum.amountPaise ?? 0) / 100,
    standardPriceInr: membershipPricePaise() / 100,
  });
});
