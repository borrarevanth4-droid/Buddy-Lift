import prisma from '@/lib/db';
import { findUserForAdmin } from '@/lib/admin';
import { requireAdmin } from '@/lib/auth';
import { handle, json, parseId } from '@/lib/http';

/** One member's activity log (sign-ins, password changes, payments, admin actions), newest first. */
export const GET = handle(async (request, { params }) => {
  await requireAdmin(request);
  const user = await findUserForAdmin(parseId((await params).id, 'User not found.'));
  const [rows, emails] = await Promise.all([
    prisma.userLog.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: 'desc' },
      take: 100,
      select: { id: true, action: true, detail: true, device: true, actorId: true, createdAt: true },
    }),
    prisma.emailLog.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: 'desc' },
      take: 50,
      select: { id: true, kind: true, status: true, reason: true, createdAt: true },
    }),
  ]);
  const actorIds = [...new Set(rows.map((r) => r.actorId).filter(Boolean))];
  const actors = actorIds.length
    ? await prisma.user.findMany({ where: { id: { in: actorIds } }, select: { id: true, fullName: true } })
    : [];
  const names = Object.fromEntries(actors.map((a) => [a.id, a.fullName || 'Admin']));
  const entries = [
    ...rows.map((r) => ({
      id: r.id,
      action: r.action,
      detail: r.detail,
      device: r.device,
      by: r.actorId ? names[r.actorId] || 'Admin' : null,
      at: r.createdAt,
    })),
    ...emails.map((e) => ({
      id: e.id,
      action: `EMAIL_${e.status}`,
      detail: e.reason ? `${e.kind}: ${e.reason}` : e.kind,
      device: null,
      by: null,
      at: e.createdAt,
    })),
  ].sort((a, b) => new Date(b.at) - new Date(a.at));
  return json({ data: entries.slice(0, 120) });
});
