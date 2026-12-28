import prisma from '@/lib/db';
import { inviterNames } from '@/lib/admin';
import { requireAdmin } from '@/lib/auth';
import { handle, json } from '@/lib/http';

/**
 * Accounts waiting for approval, with who invited them and whether they've confirmed their email.
 * ?status=rejected lists the requests an admin declined instead (they can still be approved).
 */
export const GET = handle(async (request) => {
  await requireAdmin(request);
  const rejected = new URL(request.url).searchParams.get('status') === 'rejected';
  const pending = await prisma.user.findMany({
    where: { isVerified: false, deletedAt: null, rejectedAt: rejected ? { not: null } : null, NOT: { role: 'ADMIN' } },
    select: { id: true, email: true, fullName: true, role: true, currentCompany: true, invitedByCode: true, emailVerifiedAt: true, rejectedAt: true, createdAt: true },
    orderBy: rejected ? { rejectedAt: 'desc' } : { createdAt: 'desc' },
  });
  const names = await inviterNames(pending.map((u) => u.invitedByCode));
  return json(
    pending.map(({ emailVerifiedAt, ...u }) => ({
      ...u,
      emailVerified: !!emailVerifiedAt,
      invitedByName: (u.invitedByCode && names.get(u.invitedByCode)) || (u.invitedByCode ? 'Invitation' : 'Direct'),
    })),
  );
});
