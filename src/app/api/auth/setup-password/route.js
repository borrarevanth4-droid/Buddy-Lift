import { z } from 'zod';
import prisma from '@/lib/db';
import { hashPassword } from '@/lib/crypto';
import { badRequest, clientIp, handle, parseJson } from '@/lib/http';
import { assertCanSignIn, completeLogin } from '@/lib/login';
import { verifyOtp } from '@/lib/otp';
import { rateLimit } from '@/lib/rate-limit';
import { emailField, optionalText, otpField, passwordField } from '@/lib/validation';
import { logUser } from '@/lib/userLog';

// Accepts `password` or `newPassword`, as v2 did.
const schema = z
  .object({
    email: emailField,
    otp: otpField,
    password: z.string().optional(),
    newPassword: z.string().optional(),
    fullName: optionalText(),
  })
  .transform((b) => ({ email: b.email, otp: b.otp, fullName: b.fullName, password: b.password ?? b.newPassword }))
  .pipe(z.object({ email: z.string(), otp: z.string(), fullName: z.string().nullable(), password: passwordField }));

/** First-time password setup for approved accounts without one (the /initiate flow). */
export const POST = handle(async (request) => {
  await rateLimit(`setup:ip:${clientIp(request)}`, 20, 15 * 60);
  const { email, otp, password, fullName } = await parseJson(request, schema);

  const user = await prisma.user.findFirst({ where: { email, deletedAt: null } });
  if (!user || !(await verifyOtp(email, otp))) throw badRequest('Invalid or expired code.', 'INVALID_OTP');
  assertCanSignIn(user);

  const updated = await prisma.user.update({
    where: { id: user.id },
    data: {
      passwordHash: await hashPassword(password),
      emailVerifiedAt: user.emailVerifiedAt ?? new Date(),
      sessionVersion: { increment: 1 },
      ...(fullName ? { fullName } : {}),
    },
  });
  await logUser(user.id, 'PASSWORD_SET', { request });
  return completeLogin(updated, 'Password set successfully');
});
