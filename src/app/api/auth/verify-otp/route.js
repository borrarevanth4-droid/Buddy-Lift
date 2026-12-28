import { z } from 'zod';
import prisma from '@/lib/db';
import { badRequest, clientIp, handle, json, parseJson } from '@/lib/http';
import { markInvitationUsed } from '@/lib/invitations';
import { admitIfOpen } from '@/lib/login';
import { verifyOtp } from '@/lib/otp';
import { rateLimit } from '@/lib/rate-limit';
import { emailField, otpField } from '@/lib/validation';

const schema = z.object({ email: emailField, otp: otpField });

/**
 * Confirms the email of a new sign-up. Approval stays with an admin, unless an admin turned approval
 * off: then the account is approved here and the person signs in.
 */
export const POST = handle(async (request) => {
  await rateLimit(`verify-otp:ip:${clientIp(request)}`, 30, 15 * 60);
  const { email, otp } = await parseJson(request, schema);

  const user = await prisma.user.findFirst({ where: { email, deletedAt: null } });
  if (!user || !(await verifyOtp(email, otp))) throw badRequest('Invalid or expired code.', 'INVALID_OTP');

  let current = user;
  if (!user.emailVerifiedAt) {
    current = await prisma.user.update({ where: { id: user.id }, data: { emailVerifiedAt: new Date() } });
    await markInvitationUsed(user.invitedByCode, email);
  }
  current = await admitIfOpen(current);

  return json({
    message: current.isVerified
      ? 'Email verified! Signing you in…'
      : 'Email verified! Your account is now waiting for admin approval. You can sign in once an admin approves it.',
    pendingApproval: !current.isVerified,
  });
});
