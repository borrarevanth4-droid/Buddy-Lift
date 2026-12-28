import { z } from 'zod';
import prisma from '@/lib/db';
import { findUserForAdmin } from '@/lib/admin';
import { requireAdmin } from '@/lib/auth';
import { errorJson, handle, json, parseId, parseJson } from '@/lib/http';
import { addYears } from '@/lib/login';
import { logUser } from '@/lib/userLog';

const schema = z.object({ action: z.literal('grant-year') });

/**
 * Gives a member one free year of membership: from today if it has ended (or never started), otherwise
 * added on top of the current end date. Used for legacy members after their free year, or anyone the
 * admin decides shouldn't pay.
 */
export const POST = handle(async (request, { params }) => {
  const admin = await requireAdmin(request);
  const user = await findUserForAdmin(parseId((await params).id, 'User not found.'));
  if (user.role === 'ADMIN') return errorJson(400, 'Admin accounts don\'t need a membership.', 'NOT_NEEDED');
  await parseJson(request, schema);
  const now = new Date();
  const from = user.membershipExpiry && user.membershipExpiry > now ? user.membershipExpiry : now;
  const membershipExpiry = addYears(from, 1);
  await prisma.user.update({ where: { id: user.id }, data: { isEliteMember: true, membershipExpiry } });
  await logUser(admin.id, 'ADMIN_ACTED', { device: false, detail: `Gave a free year to ${user.fullName || 'member'}` });
  await logUser(user.id, 'ADMIN_FREE_YEAR', { actorId: admin.id, device: false, detail: `Valid until ${membershipExpiry.toISOString().slice(0, 10)}` });
  return json({ message: `Free year given. Membership now ends on ${membershipExpiry.toISOString().slice(0, 10)}.`, membershipExpiry });
});
