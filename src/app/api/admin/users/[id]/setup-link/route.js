import { findUserForAdmin } from '@/lib/admin';
import { requireAdmin } from '@/lib/auth';
import { sendAccountAddedEmail } from '@/lib/email';
import { errorJson, handle, json, parseId } from '@/lib/http';
import { SETUP_LINK_DAYS, createSetupLink } from '@/lib/passwordSetup';
import { rateLimit } from '@/lib/rate-limit';
import { extraEmailsEnabled } from '@/lib/settings';
import { logUser } from '@/lib/userLog';

/** Re-sends the "set your password" email to an approved member who hasn't set one yet. */
export const POST = handle(async (request, { params }) => {
  const admin = await requireAdmin(request);
  const user = await findUserForAdmin(parseId((await params).id, 'User not found.'));
  await rateLimit(`admin-setup-link:${admin.id}`, 60, 60 * 60);
  if (user.passwordHash) return errorJson(400, 'This member already has a password. They can use Forgot password if needed.', 'PASSWORD_ALREADY_SET');
  if (!user.isVerified || user.isBlocked || user.deletedAt) return errorJson(400, 'Only approved, active members can get a setup link.', 'NOT_ELIGIBLE');
  if (!(await extraEmailsEnabled())) return errorJson(409, 'Extra emails are switched off (Admin → Requests), so this email can\'t be sent. Turn them on first.', 'EMAILS_OFF');
  // Not sendSafely: the admin should know if the email could not be sent.
  await sendAccountAddedEmail(user.email, user.fullName, await createSetupLink(user.id), SETUP_LINK_DAYS);
  await logUser(user.id, 'ADMIN_SETUP_LINK', { actorId: admin.id, device: false });
  await logUser(admin.id, 'ADMIN_ACTED', { device: false, detail: `Sent set-password email to ${user.fullName || 'member'}` });
  return json({ message: `Setup link sent to ${user.email}.` });
});
