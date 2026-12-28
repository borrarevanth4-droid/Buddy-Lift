import prisma from '@/lib/db';
import { requireAdmin } from '@/lib/auth';
import { sendAccountRestoredEmail, sendSafely } from '@/lib/email';
import { errorJson, handle, json, notFound, parseId } from '@/lib/http';
import { logUser } from '@/lib/userLog';

/**
 * Undo "Remove from BuddyLift": the member can sign in again with their old password (or Forgot
 * password) and gets their emails again. Their closed jobs stay closed. Only removed, non-admin
 * accounts; approval is unchanged (a removed pending request goes back to pending).
 */
export const POST = handle(async (request, { params }) => {
  const admin = await requireAdmin(request);
  const id = parseId((await params).id, 'User not found.');
  const user = await prisma.user.findFirst({ where: { id, deletedAt: { not: null } } });
  if (!user) throw notFound('Removed member not found.', 'USER_NOT_FOUND');
  if (user.role === 'ADMIN') return errorJson(403, 'Admin accounts cannot be restored here.', 'FORBIDDEN');

  await prisma.user.update({ where: { id }, data: { deletedAt: null, isBlocked: false } });
  await logUser(id, 'ADMIN_RESTORED', { actorId: admin.id, device: false });
  await logUser(admin.id, 'ADMIN_ACTED', { device: false, detail: `Restored ${user.fullName || 'member'}` });
  if (user.isVerified) await sendSafely(sendAccountRestoredEmail, user.email, user.fullName);
  return json({ message: user.isVerified ? 'Member restored and emailed.' : 'Restored. Their request is back in Pending.' });
});
