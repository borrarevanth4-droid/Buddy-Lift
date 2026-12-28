import { z } from 'zod';
import prisma from '@/lib/db';
import { sendPasswordResetEmail } from '@/lib/email';
import { clientIp, handle, json, parseJson } from '@/lib/http';
import { hasValidOtp, issueOtp } from '@/lib/otp';
import { rateLimit, withinRateLimit } from '@/lib/rate-limit';
import { emailField } from '@/lib/validation';
import { logUser } from '@/lib/userLog';
import { recordEmail } from '@/lib/systemLog';

const schema = z.object({ email: emailField, resend: z.boolean().nullish() });
const MESSAGE = 'If this email has an approved account, a reset code has been sent.';

/** Always the same answer, so it can't be used to find out which emails are registered. */
export const POST = handle(async (request) => {
  await rateLimit(`forgot:ip:${clientIp(request)}`, 10, 15 * 60);
  const { email, resend } = await parseJson(request, schema);

  const user = await prisma.user.findUnique({ where: { email } });
  // Only approved, unblocked accounts get a code, because reset-password signs the user in.
  // The answer is the same either way; the admin email log records why no code was sent.
  let notSent = null;
  if (!user) notSent = 'No account with this email';
  else if (user.deletedAt) notSent = 'Account was removed by an admin';
  else if (user.isBlocked) notSent = 'Account is blocked';
  else if (!user.isVerified) notSent = 'Account is not approved yet';
  else if (resend !== true && (await hasValidOtp(email))) notSent = 'Asked again while the last code is still valid (use Resend)';
  else if (!(await withinRateLimit(`otp:${email}`, 5, 15 * 60))) notSent = 'Too many codes asked for (5 in 15 minutes)';

  if (notSent) {
    await recordEmail(email, 'Password reset code', 'NOT_SENT', notSent, user?.id ?? null);
  } else {
    await sendPasswordResetEmail(email, await issueOtp(email)).catch(() => {});
    await logUser(user.id, 'PASSWORD_RESET_REQUESTED', { request });
  }
  return json({ message: MESSAGE });
});
