import prisma from '@/lib/db';
import { findUserForAdmin } from '@/lib/admin';
import { requireAdmin } from '@/lib/auth';
import { errorJson, handle, json, parseId } from '@/lib/http';
import { logUser } from '@/lib/userLog';

/** Block or unblock (body { blocked: boolean }; without it, toggles). Takes effect on the member's next request. */
export const PATCH = handle(async (request, { params }) => {
  const admin = await requireAdmin(request);
  const user = await findUserForAdmin(parseId((await params).id, 'User not found.'));
  if (user.role === 'ADMIN') return errorJson(403, 'Admin accounts cannot be blocked.', 'FORBIDDEN');

  const body = await request.json().catch(() => ({}));
  const blocked = typeof body?.blocked === 'boolean' ? body.blocked : !user.isBlocked;
  await prisma.user.update({ where: { id: user.id }, data: { isBlocked: blocked } });
  await logUser(user.id, blocked ? 'ADMIN_BLOCKED' : 'ADMIN_UNBLOCKED', { actorId: admin.id, device: false });
  await logUser(admin.id, 'ADMIN_ACTED', { device: false, detail: `${blocked ? 'Blocked' : 'Unblocked'} ${user.fullName || 'member'}` });
  return json({ message: `User ${blocked ? 'blocked' : 'unblocked'}`, isBlocked: blocked });
});
