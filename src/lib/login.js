import prisma from '@/lib/db';
import { setSessionCookie, signSession } from '@/lib/auth';
import { HttpError, json } from '@/lib/http';
import { uniqueMemberCode } from '@/lib/invitations';
import { toSessionUser } from '@/lib/mappers';
import { approvalRequired, paymentsEnabled } from '@/lib/settings';
import { logUser } from '@/lib/userLog';

/**
 * When an admin has turned approval off: a sign-up that has verified its email (and was not rejected,
 * blocked or removed) is approved on the spot, at the standard price, and goes straight to payment.
 * Returns the user as it is now. With approval on (the default) nothing changes.
 */
export async function admitIfOpen(user) {
  if (!user || user.isVerified || !user.emailVerifiedAt || user.rejectedAt || user.isBlocked || user.deletedAt || user.role === 'ADMIN') return user;
  if (await approvalRequired()) return user;
  const updated = await prisma.user.update({
    where: { id: user.id },
    data: { isVerified: true, approvedAt: new Date(), ...(user.invitationCode ? {} : { invitationCode: await uniqueMemberCode() }) },
  });
  await logUser(user.id, 'AUTO_APPROVED', { device: false, detail: 'Admin approval was turned off' });
  return updated;
}

/** Every route that signs someone in goes through this check. */
export function assertCanSignIn(user) {
  if (user.isBlocked) throw new HttpError(403, 'Your account is blocked. Please contact the admin.', 'ACCOUNT_BLOCKED');
  // Only reached after the password matched, so these statuses don't reveal accounts to strangers.
  if (user.rejectedAt) {
    throw new HttpError(403, 'Your request to join BuddyLift was not accepted. If you think this is a mistake, please contact the admin.', 'ACCOUNT_REJECTED');
  }
  // Even an approved account: approval doesn't prove the email belongs to whoever set the password.
  // (Admins are created by the seed script, which verifies them; members an admin added verify by
  // setting their password from the emailed link or Forgot password.)
  if (!user.emailVerifiedAt && user.role !== 'ADMIN') {
    throw new HttpError(403, 'Please verify your email with the code we sent before logging in.', 'UNVERIFIED_EMAIL');
  }
  if (!user.isVerified) {
    throw new HttpError(403, 'Your account is pending admin approval. You can sign in once an admin approves it.', 'ACCOUNT_PENDING');
  }
}

export function addYears(date, years) {
  const d = new Date(date);
  d.setUTCFullYear(d.getUTCFullYear() + years);
  return d;
}

/**
 * Records the first login (a legacy member's free year starts then), sets the session cookie and
 * returns the login response body v2's pages expect.
 */
export async function completeLogin(user, message = 'Login successful') {
  const current = await startSession(user);
  return json({ message, token: current.__token, accessToken: current.__token, user: toSessionUser(current, await paymentsEnabled()) });
}

/**
 * Records the first login (a legacy member's free year starts then) and sets the session cookie.
 * Shared by password and Google sign-in. Returns the user, with the token on __token.
 */
export async function startSession(user) {
  let current = user;
  if (!current.firstLoginAt) {
    const firstLoginAt = new Date();
    current = await prisma.user.update({
      where: { id: current.id },
      data: {
        firstLoginAt,
        ...(current.isLegacyMember && !current.membershipExpiry ? { membershipExpiry: addYears(firstLoginAt, 1) } : {}),
      },
    });
  }
  await logUser(current.id, 'LOGIN');
  const token = await signSession(current);
  await setSessionCookie(token);
  // The token is also returned for API clients; the pages rely on the httpOnly cookie.
  return Object.assign(current, { __token: token });
}
