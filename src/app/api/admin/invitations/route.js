import { z } from 'zod';
import prisma from '@/lib/db';
import { requireAdmin } from '@/lib/auth';
import { errorJson, handle, json, parseJson } from '@/lib/http';
import { createInvitation } from '@/lib/invitations';
import { extraEmailsEnabled } from '@/lib/settings';
import { rateLimit } from '@/lib/rate-limit';
import { emailField } from '@/lib/validation';
import { logUser } from '@/lib/userLog';

const schema = z.object({ email: emailField });

/**
 * Sent invitations, newest first: who was invited, by whom, and whether they've joined.
 * Codes are never returned.
 */
export const GET = handle(async (request) => {
  await requireAdmin(request);
  const invitations = await prisma.invitation.findMany({
    orderBy: { createdAt: 'desc' },
    take: 500,
    select: { id: true, email: true, isUsed: true, invitedById: true, createdAt: true },
  });
  const emails = [...new Set(invitations.map((i) => i.email))];
  const senderIds = [...new Set(invitations.map((i) => i.invitedById).filter(Boolean))];
  const [accounts, senders] = await Promise.all([
    prisma.user.findMany({ where: { email: { in: emails }, deletedAt: null }, select: { email: true, isVerified: true, rejectedAt: true } }),
    prisma.user.findMany({ where: { id: { in: senderIds } }, select: { id: true, fullName: true } }),
  ]);
  const accountByEmail = new Map(accounts.map((a) => [a.email, a]));
  const senderName = new Map(senders.map((u) => [u.id, u.fullName]));
  const statusOf = (inv) => {
    const account = accountByEmail.get(inv.email);
    if (!account) return inv.isUsed ? 'JOINED' : 'NOT_JOINED';
    if (account.rejectedAt) return 'REJECTED';
    return account.isVerified ? 'JOINED' : 'PENDING';
  };
  return json(
    invitations.map((inv) => ({
      id: inv.id,
      email: inv.email,
      sentBy: inv.invitedById ? senderName.get(inv.invitedById) || 'A member' : 'Admin',
      status: statusOf(inv),
      sentAt: inv.createdAt,
    })),
  );
});

/**
 * Admin invitation: emails a sign-up link with a code locked to that address. The new account still
 * needs approval in the Pending tab after it verifies its email.
 */
export const POST = handle(async (request) => {
  const admin = await requireAdmin(request);
  const { email } = await parseJson(request, schema);
  await rateLimit(`admin-invite:${admin.id}`, 100, 60 * 60);
  if (!(await extraEmailsEnabled())) return errorJson(409, 'Extra emails are switched off (Admin → Requests), so this email can\'t be sent. Turn them on first.', 'EMAILS_OFF');
  const removed = await prisma.user.findFirst({ where: { email, deletedAt: { not: null } }, select: { id: true } });
  if (removed) return errorJson(409, 'This person was removed from BuddyLift. Restore them in Members → Removed members instead.', 'REMOVED_MEMBER');
  await createInvitation(email, null);
  await logUser(admin.id, 'ADMIN_INVITED', { device: false, detail: 'Sent an invitation' });
  return json({ message: `Invitation sent to ${email}.` });
});
