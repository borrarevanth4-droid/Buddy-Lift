import prisma from '@/lib/db';
import { findUserForAdmin } from '@/lib/admin';
import { requireAdmin } from '@/lib/auth';
import { errorJson, handle, json, parseId } from '@/lib/http';
import { addYears } from '@/lib/login';
import { logUser } from '@/lib/userLog';

/**
 * Toggle legacy membership (and the LEGACY role that goes with it). A legacy member's free year starts
 * at their first sign-in (lib/login.js); someone made legacy after that, with no membership yet, starts
 * it now. Removing legacy status keeps their current end date.
 */
export const PATCH = handle(async (request, { params }) => {
  const admin = await requireAdmin(request);
  const user = await findUserForAdmin(parseId((await params).id, 'User not found.'));
  if (user.role === 'ADMIN') return errorJson(403, 'Cannot change legacy status of an admin account.', 'FORBIDDEN');

  const isLegacyMember = !user.isLegacyMember;
  const startFreeYear = isLegacyMember && user.firstLoginAt && !user.membershipExpiry;
  await prisma.user.update({
    where: { id: user.id },
    data: { isLegacyMember, role: isLegacyMember ? 'LEGACY' : 'USER', ...(startFreeYear ? { membershipExpiry: addYears(new Date(), 1) } : {}) },
  });
  await logUser(user.id, isLegacyMember ? 'ADMIN_LEGACY_ON' : 'ADMIN_LEGACY_OFF', { actorId: admin.id, device: false });
  await logUser(admin.id, 'ADMIN_ACTED', { device: false, detail: `${isLegacyMember ? 'Made legacy' : 'Removed legacy from'} ${user.fullName || 'member'}` });
  return json({ message: `User ${isLegacyMember ? 'marked as' : 'removed from'} legacy`, isLegacyMember });
});
