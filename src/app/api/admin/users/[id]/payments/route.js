import prisma from '@/lib/db';
import { findUserForAdmin } from '@/lib/admin';
import { requireAdmin } from '@/lib/auth';
import { handle, json, parseId } from '@/lib/http';
import { toAdminPayment } from '@/lib/adminPayments';

/** One member's payment history (paid, started and failed), newest first. */
export const GET = handle(async (request, { params }) => {
  await requireAdmin(request);
  const user = await findUserForAdmin(parseId((await params).id, 'User not found.'));
  const rows = await prisma.payment.findMany({
    where: { userId: user.id },
    orderBy: { createdAt: 'desc' },
    take: 50,
    include: { discountCode: { select: { code: true } } },
  });
  return json({ data: rows.map((p) => toAdminPayment(p)) });
});
