import prisma from '@/lib/db';
import { requireUser } from '@/lib/auth';
import { handle, json } from '@/lib/http';
import { toOwnProfile } from '@/lib/mappers';
import { extraEmailsEnabled, paymentsEnabled } from '@/lib/settings';

// Unpaid members need their session too: the pages use it to send them to /membership.
export const GET = handle(async (request) => {
  const user = await requireUser(request, { allowUnpaid: true });
  const [referralsGiven, referralsReceived, paymentsOn, emailsOn] = await Promise.all([
    prisma.application.count({ where: { referrerId: user.id } }),
    prisma.application.count({ where: { applicantId: user.id } }),
    paymentsEnabled(),
    extraEmailsEnabled(),
  ]);
  return json({
    ...toOwnProfile(user, paymentsOn),
    referralsGiven,
    referralsReceived,
    // Invite Buddy sends an email, so it is hidden while extra emails are switched off.
    canInviteByEmail: emailsOn,
    trustScore: Math.min(100, referralsGiven * 10 + referralsReceived * 5),
  });
});
