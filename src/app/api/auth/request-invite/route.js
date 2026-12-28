import { z } from 'zod';
import prisma from '@/lib/db';
import { sendAccountExistsEmail, sendSafely } from '@/lib/email';
import { clientIp, handle, json, parseJson } from '@/lib/http';
import { resolveInviteCode } from '@/lib/invitations';
import { rateLimit, withinRateLimit } from '@/lib/rate-limit';
import { emailField, optionalText, requiredText } from '@/lib/validation';

const schema = z.object({
  email: emailField,
  fullName: requiredText('Full name is required'),
  currentCompany: optionalText(),
  inviteCode: optionalText(40),
  message: optionalText(2000),
});

const MESSAGE = 'Request received. An admin will review it shortly.';

/**
 * Request access without choosing a password (an admin approves, then Forgot password sets one).
 * Same answer for every email: it used to say "already registered" or "already pending", which
 * let anyone check who is a member. An existing member gets an email instead.
 */
export const POST = handle(async (request) => {
  await rateLimit(`request-invite:ip:${clientIp(request)}`, 10, 60 * 60);
  const { email, fullName, currentCompany, inviteCode, message } = await parseJson(request, schema);

  // Checked before looking the email up, so a bad code gets the same error for every email.
  const invite = inviteCode ? await resolveInviteCode(inviteCode, email) : null;
  const existing = await prisma.user.findUnique({ where: { email }, select: { isVerified: true, fullName: true, deletedAt: true } });
  if (existing) {
    if (existing.isVerified && !existing.deletedAt && (await withinRateLimit(`account-exists:${email}`, 2, 60 * 60))) {
      await sendSafely(sendAccountExistsEmail, email, existing.fullName, false);
    }
    return json({ message: MESSAGE });
  }

  await prisma.$transaction([
    prisma.inviteRequest.create({ data: { email, fullName, message } }),
    prisma.user.create({ data: { email, fullName, currentCompany, invitedByCode: invite?.code ?? null, isVerified: false, role: 'INVITED' } }),
  ]);
  return json({ message: MESSAGE });
});
