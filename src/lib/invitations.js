/**
 * Invitations: codes emailed to a specific address (by a member or an admin), plus each approved
 * member's personal invitation code.
 */
import prisma from '@/lib/db';
import { generateInvitationCode } from '@/lib/crypto';
import { sendBuddyInvitationEmail, sendInvitationEmail } from '@/lib/email';
import { HttpError } from '@/lib/http';

async function uniqueInvitationCode() {
  for (let attempt = 0; attempt < 10; attempt++) {
    const code = generateInvitationCode(8);
    if (!(await prisma.invitation.findUnique({ where: { code }, select: { id: true } }))) return code;
  }
  throw new Error('Failed to generate a unique invitation code');
}

/** Personal code for a newly approved member (unique across users). */
export async function uniqueMemberCode() {
  for (let attempt = 0; attempt < 10; attempt++) {
    const code = generateInvitationCode(8);
    if (!(await prisma.user.findUnique({ where: { invitationCode: code }, select: { id: true } }))) return code;
  }
  throw new Error('Failed to generate a unique invitation code');
}

/**
 * Creates (or re-sends) an invitation for `email` and emails it.
 * @param {string} email already normalised to lowercase
 * @param {string|null} invitedByUserId the inviting member, or null for an admin invitation
 */
export async function createInvitation(email, invitedByUserId = null) {
  if (await prisma.user.findUnique({ where: { email }, select: { id: true } })) {
    throw new HttpError(409, 'This email is already registered.', 'ALREADY_REGISTERED');
  }

  const inviter = invitedByUserId
    ? await prisma.user.findUnique({ where: { id: invitedByUserId }, select: { fullName: true, designation: true, currentCompany: true } })
    : null;

  const invitation =
    (await prisma.invitation.findFirst({ where: { email, isUsed: false } })) ??
    (await prisma.invitation.create({ data: { email, code: await uniqueInvitationCode(), invitedById: invitedByUserId } }));

  if (inviter) {
    await sendBuddyInvitationEmail(email, invitation.code, inviter.fullName, inviter.designation || '', inviter.currentCompany || '');
  } else {
    await sendInvitationEmail(email, invitation.code);
  }
  return invitation;
}

// One message for every bad code, so guessing can't tell "exists for someone else" from "doesn't exist".
const BAD_CODE = 'This invitation code is not valid for this email address. Please check it and try again.';

/**
 * Checks an invite code entered at sign-up. Valid codes are:
 *   - an unused invitation sent to this same email, or
 *   - an approved member's personal invitation code.
 * Returns { code, invitationId } or throws a 400. (v2 stored whatever code was typed, unchecked.)
 */
export async function resolveInviteCode(rawCode, email) {
  const code = String(rawCode).trim().toUpperCase();
  const invitation = await prisma.invitation.findFirst({ where: { code: { equals: code, mode: 'insensitive' } } });
  if (invitation) {
    if (invitation.isUsed || invitation.email.toLowerCase() !== email) {
      throw new HttpError(400, BAD_CODE, 'INVALID_INVITE_CODE');
    }
    return { code: invitation.code, invitationId: invitation.id };
  }
  const member = await prisma.user.findFirst({
    where: { invitationCode: code, isVerified: true, isBlocked: false, deletedAt: null },
    select: { id: true },
  });
  if (!member) throw new HttpError(400, BAD_CODE, 'INVALID_INVITE_CODE');
  return { code, invitationId: null };
}

/** Marks an email-specific invitation used once its invitee has verified their email. */
export async function markInvitationUsed(code, email) {
  if (!code) return;
  await prisma.invitation.updateMany({ where: { code, email, isUsed: false }, data: { isUsed: true } });
}
