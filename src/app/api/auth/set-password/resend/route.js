import { z } from 'zod';
import prisma from '@/lib/db';
import { sendAccountAddedEmail, sendSafely } from '@/lib/email';
import { clientIp, handle, json, parseJson } from '@/lib/http';
import { SETUP_LINK_DAYS, createSetupLink } from '@/lib/passwordSetup';
import { rateLimit, withinRateLimit } from '@/lib/rate-limit';
import { emailField } from '@/lib/validation';

const schema = z.object({ email: emailField });
const MESSAGE = 'If this email belongs to a member who still needs to set a password, we have sent a new link.';

/**
 * Emails a fresh set-password link. Same answer for every email (no account lookups); a link is
 * only sent to approved, active members who have no password yet.
 */
export const POST = handle(async (request) => {
  await rateLimit(`set-password-resend:ip:${clientIp(request)}`, 10, 60 * 60);
  const { email } = await parseJson(request, schema);
  const user = await prisma.user.findFirst({ where: { email, deletedAt: null } });
  if (user && user.isVerified && !user.isBlocked && !user.passwordHash && (await withinRateLimit(`setup-link:${email}`, 3, 60 * 60))) {
    await sendSafely(sendAccountAddedEmail, email, user.fullName, await createSetupLink(user.id), SETUP_LINK_DAYS);
  }
  return json({ message: MESSAGE });
});
