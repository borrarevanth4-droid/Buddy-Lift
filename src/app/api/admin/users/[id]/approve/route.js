import prisma from '@/lib/db';
import { findUserForAdmin, inviterNames } from '@/lib/admin';
import { requireAdmin } from '@/lib/auth';
import { sendApprovalEmail, sendSafely } from '@/lib/email';
import { errorJson, handle, json, parseId } from '@/lib/http';
import { uniqueMemberCode } from '@/lib/invitations';
import { addYears } from '@/lib/login';
import { priceForMember } from '@/lib/memberPrice';
import { logUser } from '@/lib/userLog';

/**
 * Approve a pending account and decide what they pay:
 *   { grantFreeMembership: true }  a free year now, nothing to pay;
 *   { priceInr: 2000 }            their own price for the membership (coupons still apply on top);
 *   nothing                       the standard price.
 */
export const PATCH = handle(async (request, { params }) => {
  const admin = await requireAdmin(request);
  const user = await findUserForAdmin(parseId((await params).id, 'User not found.'));
  const body = await request.json().catch(() => ({}));
  if (user.isVerified) return json({ message: 'User is already approved' });
  const free = body?.grantFreeMembership === true;
  const price = free ? { paise: null } : priceForMember(body?.priceInr);
  if (price.error) return errorJson(400, price.error, 'VALIDATION_ERROR');

  await prisma.user.update({
    where: { id: user.id },
    data: {
      isVerified: true,
      approvedAt: new Date(),
      membershipPricePaise: price.paise,
      rejectedAt: null, // an admin may approve someone they rejected earlier
      ...(user.invitationCode ? {} : { invitationCode: await uniqueMemberCode() }),
      ...(free ? { isEliteMember: true, membershipExpiry: addYears(new Date(), 1) } : {}),
    },
  });

  const inviterName = user.invitedByCode ? (await inviterNames([user.invitedByCode])).get(user.invitedByCode) ?? null : null;
  await sendSafely(sendApprovalEmail, user.email, user.fullName, inviterName);
  await logUser(user.id, 'ADMIN_APPROVED', { actorId: admin.id, device: false });
  await logUser(admin.id, 'ADMIN_ACTED', { device: false, detail: `Approved ${user.fullName || 'member'}` });
  return json({ message: 'User approved' });
});
