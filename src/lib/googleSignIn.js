import prisma from '@/lib/db';
import { HttpError } from '@/lib/http';
import { markInvitationUsed, resolveInviteCode } from '@/lib/invitations';
import { admitIfOpen, assertCanSignIn } from '@/lib/login';
import { logUser } from '@/lib/userLog';

/**
 * Who a Google sign-in becomes. Google proved the person owns the email, so (like a correct
 * password) it is fine to tell them their account's status.
 *   - existing member  → signed in to that account (the email is marked verified if it wasn't)
 *   - new email        → a new sign-up, email already verified; admin approval as usual
 *   - removed account  → refused, like sign-up
 *   - admin account    → refused: admins sign in with their password
 * Every sign-in still goes through assertCanSignIn (blocked, rejected, waiting for approval).
 * Returns the user to start a session for; throws HttpError otherwise.
 */
export async function userForGoogle({ email, emailVerified, name }, { inviteCode = null } = {}) {
  if (!email || !emailVerified) throw new HttpError(403, 'Your Google account has no verified email.', 'GOOGLE_EMAIL_UNVERIFIED');

  let user = await prisma.user.findUnique({ where: { email } });
  if (user?.deletedAt) throw new HttpError(403, 'This account was removed. Please contact the admin.', 'ACCOUNT_REMOVED');
  if (user?.role === 'ADMIN') throw new HttpError(403, 'Admins sign in with their email and password.', 'ADMIN_PASSWORD_ONLY');

  if (!user) {
    const invite = inviteCode ? await resolveInviteCode(inviteCode, email).catch(() => null) : null;
    user = await prisma.user.create({
      data: {
        email,
        fullName: name || email.split('@')[0],
        emailVerifiedAt: new Date(),
        invitedByCode: invite?.code ?? null,
        joinedVia: invite ? 'INVITE_LINK' : 'SIGN_UP',
        isVerified: false,
        role: 'INVITED',
      },
    });
    await markInvitationUsed(user.invitedByCode, email);
    await logUser(user.id, 'SIGNED_UP', { device: false, detail: 'With Google' });
  } else if (!user.emailVerifiedAt) {
    // The account was never verified, so its password may have been set by someone else using this
    // email. The inbox owner (proved by Google) takes it over: that password stops working and any
    // session made with it ends. They can set their own with Forgot password.
    user = await prisma.user.update({
      where: { id: user.id },
      data: { emailVerifiedAt: new Date(), passwordHash: null, sessionVersion: { increment: 1 } },
    });
    await markInvitationUsed(user.invitedByCode, email);
  }

  user = await admitIfOpen(user);
  try {
    assertCanSignIn(user);
  } catch (err) {
    await logUser(user.id, 'LOGIN_FAILED', { device: false, detail: `Google: ${err?.code || 'refused'}` });
    throw err;
  }
  return user;
}
