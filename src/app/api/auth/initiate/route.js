import { z } from 'zod';
import prisma from '@/lib/db';
import { sendOtpEmail } from '@/lib/email';
import { clientIp, handle, json, parseJson } from '@/lib/http';
import { hasValidOtp, issueOtp } from '@/lib/otp';
import { rateLimit, withinRateLimit } from '@/lib/rate-limit';
import { emailField } from '@/lib/validation';
import { recordEmail } from '@/lib/systemLog';

const schema = z.object({ email: emailField, resend: z.boolean().nullish() });

const MESSAGE = 'If this account can set up a password, we have emailed a code. Otherwise, sign in with your password or use Forgot password.';

/**
 * Email-first login step (kept for API compatibility; the login page calls /login directly).
 * It answers the same way for every email, so it can't be used to discover who has an account,
 * whether it is approved or blocked, or whether it has a password. (It used to say all of that.)
 * A code is only emailed to approved, unblocked accounts that have no password yet.
 */
export const POST = handle(async (request) => {
  await rateLimit(`initiate:ip:${clientIp(request)}`, 30, 15 * 60);
  const { email, resend } = await parseJson(request, schema);

  const user = await prisma.user.findUnique({ where: { email } });
  let notSent = null;
  if (!user) notSent = 'No account with this email';
  else if (user.deletedAt) notSent = 'Account was removed by an admin';
  else if (user.isBlocked) notSent = 'Account is blocked';
  else if (!user.isVerified) notSent = 'Account is not approved yet';
  else if (user.passwordHash) notSent = 'Has a password: sign in with it or use Forgot password';
  else if (resend !== true && (await hasValidOtp(email))) notSent = 'Asked again while the last code is still valid (use Resend)';
  else if (!(await withinRateLimit(`otp:${email}`, 5, 15 * 60))) notSent = 'Too many codes asked for (5 in 15 minutes)';

  if (notSent) await recordEmail(email, 'Verification code', 'NOT_SENT', notSent, user?.id ?? null);
  else await sendOtpEmail(email, await issueOtp(email)).catch(() => {});
  return json({ message: MESSAGE });
});
