import prisma from '@/lib/db';
import { requireAdmin } from '@/lib/auth';
import { handle, json } from '@/lib/http';

const EMAIL_STATUS = { failed: ['FAILED', 'NOT_SENT'] };

/**
 * Admin → Analytics → Logs: ?type=emails (every email sent, failed or not sent and why; &only=failed
 * for problems only) or ?type=errors (unexpected server errors). Latest 300, newest first; 90 days kept.
 */
export const GET = handle(async (request) => {
  await requireAdmin(request);
  const url = new URL(request.url);

  if (url.searchParams.get('type') === 'usage') {
    const [row] = await prisma.$queryRaw`SELECT pg_database_size(current_database())::bigint AS bytes`;
    return json({ usedMb: Math.round(Number(row?.bytes || 0) / 1024 / 1024), limitMb: 500 });
  }

  if (url.searchParams.get('type') === 'errors') {
    const rows = await prisma.errorLog.findMany({ orderBy: { createdAt: 'desc' }, take: 300 });
    return json({ data: rows.map((r) => ({ id: r.id, method: r.method, path: r.path, message: r.message, at: r.createdAt })) });
  }

  const only = EMAIL_STATUS[url.searchParams.get('only')];
  const rows = await prisma.emailLog.findMany({
    where: only ? { status: { in: only } } : {},
    orderBy: { createdAt: 'desc' },
    take: 300,
    select: { id: true, kind: true, status: true, reason: true, toMasked: true, createdAt: true, user: { select: { id: true, fullName: true, email: true } } },
  });
  return json({
    data: rows.map((r) => ({
      id: r.id, kind: r.kind, status: r.status, reason: r.reason, at: r.createdAt,
      // Members are named (admins see their email anyway); anyone else only by the masked address.
      who: r.user ? { name: r.user.fullName || null, email: r.user.email } : { name: null, email: r.toMasked },
    })),
  });
});
