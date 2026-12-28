import prisma from '@/lib/db';
import { findUserForAdmin } from '@/lib/admin';
import { requireAdmin } from '@/lib/auth';
import { sendRejectionEmail, sendSafely } from '@/lib/email';
import { errorJson, handle, json, parseId } from '@/lib/http';
import { logUser } from '@/lib/userLog';

/**
 * Reject a pending request. Only for accounts that were never approved. The account is kept and marked
 * rejected (not deleted), so the person sees "not accepted" when they sign in instead of "invalid email
 * or password", and can't sign up again with the same email. (v2 would also hard-delete approved members.)
 */
export const DELETE = handle(async (request, { params }) => {
  const admin = await requireAdmin(request);
  const user = await findUserForAdmin(parseId((await params).id, 'User not found.'));
  if (user.role === 'ADMIN') return errorJson(403, 'Cannot reject an admin account.', 'FORBIDDEN');
  if (user.isVerified) return errorJson(400, 'This member is already approved. Use Block or Delete instead.', 'ALREADY_APPROVED');

  if (user.rejectedAt) return json({ message: 'User already rejected' });

  await prisma.$transaction([
    prisma.otpCache.deleteMany({ where: { email: user.email } }),
    prisma.user.update({ where: { id: user.id }, data: { rejectedAt: new Date() } }),
  ]);
  await sendSafely(sendRejectionEmail, user.email, user.fullName);
  await logUser(user.id, 'ADMIN_REJECTED', { actorId: admin.id, device: false });
  await logUser(admin.id, 'ADMIN_ACTED', { device: false, detail: `Rejected ${user.fullName || 'member'}` });
  return json({ message: 'User rejected' });
});
