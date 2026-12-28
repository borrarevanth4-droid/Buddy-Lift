import { z } from 'zod';
import prisma from '@/lib/db';
import { hashPassword } from '@/lib/crypto';
import { badRequest, clientIp, handle, parseJson } from '@/lib/http';
import { assertCanSignIn, completeLogin } from '@/lib/login';
import { verifyOtp } from '@/lib/otp';
import { rateLimit } from '@/lib/rate-limit';
import { emailField, otpField, passwordField } from '@/lib/validation';
import { logUser } from '@/lib/userLog';

const schema = z.object({ email: emailField, otp: otpField, newPassword: passwordField });

/** Sets a new password with an emailed code and signs in. Also how imported members set their first password. */
export const POST = handle(async (request) => {
  await rateLimit(`reset:ip:${clientIp(request)}`, 20, 15 * 60);
  const { email, otp, newPassword } = await parseJson(request, schema);

  const user = await prisma.user.findFirst({ where: { email, deletedAt: null } });
  if (!user || !(await verifyOtp(email, otp))) throw badRequest('Invalid or expired code.', 'INVALID_OTP');
  assertCanSignIn(user);

  const updated = await prisma.user.update({
    where: { id: user.id },
    // A new password signs out every other session (e.g. someone who had the old password).
    data: { passwordHash: await hashPassword(newPassword), emailVerifiedAt: user.emailVerifiedAt ?? new Date(), sessionVersion: { increment: 1 } },
  });
  await logUser(user.id, 'PASSWORD_RESET', { request });
  return completeLogin(updated, 'Password reset successfully');
});
