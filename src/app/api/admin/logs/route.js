import prisma from '@/lib/db';
import { requireAdmin } from '@/lib/auth';
import { handle, json } from '@/lib/http';

const FILTERS = {
  all: {},
  admin: { action: { startsWith: 'ADMIN_' } },
  failed: { action: 'LOGIN_FAILED' },
  signins: { action: { in: ['LOGIN', 'LOGOUT', 'LOGIN_FAILED'] } },
  payments: { action: 'PAID' },
};

/** Recent activity across all accounts for the admin log, newest first (?filter=all|admin|failed|signins|payments). */
export const GET = handle(async (request) => {
  await requireAdmin(request);
  const filter = new URL(request.url).searchParams.get('filter');
  const where = FILTERS[filter] || FILTERS.all;
  const rows = await prisma.userLog.findMany({
    where,
    orderBy: { createdAt: 'desc' },
    take: 200,
    select: {
      id: true, action: true, detail: true, device: true, actorId: true, createdAt: true,
      user: { select: { id: true, fullName: true, email: true, role: true } },
    },
  });
  const actorIds = [...new Set(rows.map((r) => r.actorId).filter(Boolean))];
  const actors = actorIds.length ? await prisma.user.findMany({ where: { id: { in: actorIds } }, select: { id: true, fullName: true } }) : [];
  const names = Object.fromEntries(actors.map((a) => [a.id, a.fullName || 'Admin']));
  return json({
    data: rows.map((r) => ({
      id: r.id,
      action: r.action,
      detail: r.detail,
      device: r.device,
      by: r.actorId ? names[r.actorId] || 'Admin' : null,
      at: r.createdAt,
      who: { id: r.user.id, name: r.user.fullName || null, email: r.user.email, isAdmin: r.user.role === 'ADMIN' },
    })),
  });
});
