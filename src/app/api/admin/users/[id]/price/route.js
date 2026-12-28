import { z } from 'zod';
import prisma from '@/lib/db';
import { findUserForAdmin } from '@/lib/admin';
import { requireAdmin } from '@/lib/auth';
import { errorJson, handle, json, parseId, parseJson } from '@/lib/http';
import { priceForMember } from '@/lib/memberPrice';
import { membershipPricePaise } from '@/lib/razorpay';
import { logUser } from '@/lib/userLog';

const schema = z.object({ priceInr: z.union([z.number(), z.string(), z.null()]) });

/**
 * Set what this member pays for their membership (next payment or renewal). null = standard price.
 * A payment already started keeps its amount; the member's next order uses the new price.
 */
export const PATCH = handle(async (request, { params }) => {
  const admin = await requireAdmin(request);
  const user = await findUserForAdmin(parseId((await params).id, 'User not found.'));
  if (user.role === 'ADMIN') return errorJson(400, 'Admin accounts don\'t pay for membership.', 'NOT_NEEDED');
  const { priceInr } = await parseJson(request, schema);
  const price = priceForMember(priceInr);
  if (price.error) return errorJson(400, price.error, 'VALIDATION_ERROR');
  await prisma.user.update({ where: { id: user.id }, data: { membershipPricePaise: price.paise } });
  const inr = (price.paise ?? membershipPricePaise()) / 100;
  await logUser(admin.id, 'ADMIN_ACTED', { device: false, detail: `Changed price for ${user.fullName || 'member'}` });
  await logUser(user.id, 'ADMIN_PRICE', { actorId: admin.id, device: false, detail: price.paise == null ? 'Standard price' : `₹${inr.toLocaleString('en-IN')}` });
  return json({
    message: price.paise == null ? `${user.fullName || 'Member'} pays the standard price (₹${inr.toLocaleString('en-IN')}).` : `${user.fullName || 'Member'} now pays ₹${inr.toLocaleString('en-IN')}.`,
    membershipPriceInr: price.paise == null ? null : inr,
  });
});
