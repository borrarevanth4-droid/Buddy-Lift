import prisma from '@/lib/db';
import { requireAdmin } from '@/lib/auth';
import { handle, json } from '@/lib/http';

/** Members an admin removed, newest first: only what the Restore list shows. */
export const GET = handle(async (request) => {
  await requireAdmin(request);
  const users = await prisma.user.findMany({
    where: { deletedAt: { not: null }, NOT: { role: 'ADMIN' } },
    select: { id: true, fullName: true, email: true, deletedAt: true },
    orderBy: { deletedAt: 'desc' },
    take: 500,
  });
  return json(users.map((u) => ({ id: u.id, fullName: u.fullName, email: u.email, removedAt: u.deletedAt })));
});
