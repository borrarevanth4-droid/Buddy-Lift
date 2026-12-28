import prisma from '@/lib/db';
import { findUserForAdmin } from '@/lib/admin';
import { requireAdmin } from '@/lib/auth';
import { errorJson, handle, json, parseId } from '@/lib/http';
import { logUser } from '@/lib/userLog';

/**
 * Remove a member. A soft delete: they can no longer sign in and their jobs are closed, but other
 * members' applications and history stay. (v2 hard-deleted the user, which cascaded to their jobs
 * and every application to those jobs.)
 */
export const DELETE = handle(async (request, { params }) => {
  const admin = await requireAdmin(request);
  const id = parseId((await params).id, 'User not found.');
  if (id === admin.id) return errorJson(400, 'You cannot delete your own account.', 'SELF_DELETE');
  const user = await findUserForAdmin(id);
  if (user.role === 'ADMIN') return errorJson(403, 'Admin accounts cannot be deleted.', 'FORBIDDEN');

  await prisma.$transaction([
    prisma.job.updateMany({ where: { postedById: id }, data: { isActive: false } }),
    prisma.user.update({ where: { id }, data: { deletedAt: new Date(), isBlocked: true } }),
  ]);
  await logUser(id, 'ADMIN_REMOVED', { actorId: admin.id, device: false });
  await logUser(admin.id, 'ADMIN_ACTED', { device: false, detail: `Removed ${user.fullName || 'member'}` });
  return json({ message: 'User deleted' });
});
