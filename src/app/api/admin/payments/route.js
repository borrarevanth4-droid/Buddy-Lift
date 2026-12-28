import prisma from '@/lib/db';
import { requireAdmin } from '@/lib/auth';
import { handle, json } from '@/lib/http';
import { toAdminPayment } from '@/lib/adminPayments';

// Payments are either CREATED (started, not finished) or PAID.
const STATUSES = new Set(['PAID', 'CREATED']);

/**
 * Membership payments for the admin Payments section, newest first (last 500), with totals.
 * ?status=PAID (default) / CREATED (started but not finished) / all.
 */
export const GET = handle(async (request) => {
  await requireAdmin(request);
  const wanted = (new URL(request.url).searchParams.get('status') || 'PAID').toUpperCase();
  const where = STATUSES.has(wanted) ? { status: wanted } : {};
  const [rows, totals, byStatus, byMethod] = await Promise.all([
    prisma.payment.findMany({
      where,
      orderBy: wanted === 'PAID' ? { paidAt: 'desc' } : { createdAt: 'desc' },
      take: 500,
      include: { user: { select: { id: true, fullName: true, email: true, isLegacyMember: true } }, discountCode: { select: { code: true } } },
    }),
    prisma.payment.aggregate({ where: { status: 'PAID' }, _sum: { amountPaise: true, discountPaise: true }, _count: { _all: true } }),
    prisma.payment.groupBy({ by: ['status'], _count: { _all: true } }),
    prisma.payment.groupBy({ by: ['method'], where: { status: 'PAID' }, _count: { _all: true }, _sum: { amountPaise: true } }),
  ]);
  return json({
    totalCount: totals._count._all,
    totalPaidInr: (totals._sum.amountPaise ?? 0) / 100,
    totalDiscountInr: (totals._sum.discountPaise ?? 0) / 100,
    counts: Object.fromEntries(byStatus.map((s) => [s.status, s._count._all])),
    byMode: byMethod.map((m) => ({ mode: (m.method || 'RAZORPAY').toUpperCase(), count: m._count._all, paidInr: (m._sum.amountPaise ?? 0) / 100 })),
    data: rows.map(toAdminPayment),
  });
});
