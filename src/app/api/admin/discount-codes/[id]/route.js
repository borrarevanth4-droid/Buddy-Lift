import { z } from 'zod';
import prisma from '@/lib/db';
import { requireAdmin } from '@/lib/auth';
import { toAdminCode } from '@/lib/discounts';
import { toAdminPayment } from '@/lib/adminPayments';
import { handle, json, notFound, parseId, parseJson } from '@/lib/http';
import { logUser } from '@/lib/userLog';

const schema = z.object({ isActive: z.boolean() });

/** One code with everyone who used it (paid with it), newest first. */
export const GET = handle(async (request, { params }) => {
  await requireAdmin(request);
  const id = parseId((await params).id, 'Code not found.');
  const code = await prisma.discountCode.findUnique({ where: { id } });
  if (!code) throw notFound('Code not found.');
  const uses = await prisma.payment.findMany({
    where: { discountCodeId: id, status: 'PAID' },
    orderBy: { paidAt: 'desc' },
    take: 500,
    include: { user: { select: { id: true, fullName: true, email: true, isLegacyMember: true } }, discountCode: { select: { code: true } } },
  });
  const list = uses.map(toAdminPayment);
  return json({
    code: toAdminCode(code),
    uses: list,
    totals: { uses: list.length, discountInr: list.reduce((s, u) => s + u.discountInr, 0), paidInr: list.reduce((s, u) => s + u.paidInr, 0) },
  });
});

/** Pause or resume a code. Codes aren't deleted, so past payments keep showing which code they used. */
export const PATCH = handle(async (request, { params }) => {
  const admin = await requireAdmin(request);
  const id = parseId((await params).id, 'Code not found.');
  const { isActive } = await parseJson(request, schema);
  const existing = await prisma.discountCode.findUnique({ where: { id } });
  if (!existing) throw notFound('Code not found.');
  const code = await prisma.discountCode.update({ where: { id }, data: { isActive } });
  await logUser(admin.id, isActive ? 'ADMIN_COUPON_RESUMED' : 'ADMIN_COUPON_PAUSED', { device: false, detail: code.code });
  return json({ message: `Code ${code.code} ${isActive ? 'resumed' : 'paused'}.`, code: toAdminCode(code) });
});
