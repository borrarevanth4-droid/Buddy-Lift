import { z } from 'zod';
import prisma from '@/lib/db';
import { hashPassword } from '@/lib/crypto';
import { sendAccountExistsEmail, sendOtpEmail, sendSafely } from '@/lib/email';
import { clientIp, handle, json, parseJson } from '@/lib/http';
import { resolveInviteCode } from '@/lib/invitations';
import { issueOtp } from '@/lib/otp';
import { rateLimit, withinRateLimit } from '@/lib/rate-limit';
import { emailField, optionalText, passwordField, requiredText } from '@/lib/validation';
import { recordEmail } from '@/lib/systemLog';

const schema = z.object({
  fullName: requiredText('Full name is required'),
  email: emailField,
  password: passwordField,
  currentCompany: optionalText(),
  inviteCode: optionalText(40),
  // True when the code came from an invite link (?code=…) rather than being typed in.
  viaLink: z.boolean().optional(),
});

// Same answer for every email, so sign-up can't be used to find out who is a member.
const MESSAGE = 'Check your email. If this is a new account, enter the 6-digit code we sent to verify it.';

/**
 * Sign-up: creates a pending account and emails a verification code. Verifying the code only proves
 * the email; an admin still has to approve the account before it can log in.
 * (v2 approved accounts as soon as the email code was entered, so anyone could join.)
 */
export const POST = handle(async (request) => {
  await rateLimit(`register:ip:${clientIp(request)}`, 10, 60 * 60);
  const { fullName, email, password, currentCompany, inviteCode, viaLink } = await parseJson(request, schema);

  const invite = inviteCode ? await resolveInviteCode(inviteCode, email) : null;
  const joinedVia = invite ? (viaLink ? 'INVITE_LINK' : 'INVITE_CODE') : 'SIGN_UP';
  const existing = await prisma.user.findUnique({ where: { email } });
  const passwordHash = await hashPassword(password);

  if (existing) {
    // Approved, deleted, rejected or already email-verified accounts can't be claimed again through sign-up.
    // The answer looks exactly like a new sign-up; the real owner gets an email explaining it.
    // (It used to reply "already registered", which let anyone check who is a member.)
    if (existing.isVerified || existing.deletedAt || existing.rejectedAt || existing.emailVerifiedAt) {
      // A rejected person already got the rejection email; signing in tells them again.
      if (!existing.deletedAt && !existing.rejectedAt && (await withinRateLimit(`account-exists:${email}`, 2, 60 * 60))) {
        await sendSafely(sendAccountExistsEmail, email, existing.fullName, !existing.isVerified);
      } else {
        const why = existing.deletedAt ? 'Signed up again, but the account was removed by an admin (restore it in Members)'
          : existing.rejectedAt ? 'Signed up again, but the request was not accepted earlier'
            : 'Signed up again with an existing account (notice already emailed this hour)';
        await recordEmail(email, 'Verification code', 'NOT_SENT', why, existing.id);
      }
      return json({ message: MESSAGE });
    }
    // A sign-up that never verified its email: let the owner of the inbox start over.
    await prisma.user.update({
      where: { id: existing.id },
      data: { fullName, passwordHash, currentCompany, invitedByCode: invite?.code ?? existing.invitedByCode, ...(invite || !existing.invitedByCode ? { joinedVia } : {}) },
    });
  } else {
    await prisma.user.create({
      data: { email, fullName, passwordHash, currentCompany, invitedByCode: invite?.code ?? null, joinedVia, isVerified: false, role: 'INVITED' },
    });
  }

  if (await withinRateLimit(`otp:${email}`, 5, 15 * 60)) {
    await sendOtpEmail(email, await issueOtp(email)).catch(() => {});
  } else {
    await recordEmail(email, 'Verification code', 'NOT_SENT', 'Too many codes asked for (5 in 15 minutes)');
  }
  return json({ message: MESSAGE });
});
