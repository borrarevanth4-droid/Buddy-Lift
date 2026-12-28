import { z } from 'zod';
import prisma from '@/lib/db';
import { findUserForAdmin } from '@/lib/admin';
import { requireAdmin } from '@/lib/auth';
import { errorJson, handle, json, parseId, parseJson } from '@/lib/http';

const schema = z.object({ isVerified: z.boolean().optional(), isBlocked: z.boolean().optional() });

/** Set approval / blocked flags directly. */
export const PUT = handle(async (request, { params }) => {
  const admin = await requireAdmin(request);
  const id = parseId((await params).id, 'User not found.');
  const data = await parseJson(request, schema);
  const user = await findUserForAdmin(id);
  if (user.role === 'ADMIN' && (data.isBlocked === true || data.isVerified === false)) {
    return errorJson(403, 'Admin accounts cannot be blocked or unapproved.', 'FORBIDDEN');
  }
  if (id === admin.id) return errorJson(400, 'You cannot change your own account here.', 'SELF_UPDATE');

  const updated = await prisma.user.update({
    where: { id },
    // Approving here also lifts an earlier rejection (same as the Approve button).
    data: data.isVerified === true
      ? { ...data, rejectedAt: null, ...(user.isVerified ? {} : { approvedAt: new Date() }) }
      : data,
    select: { id: true, email: true, fullName: true, role: true, isVerified: true, isBlocked: true },
  });
  return json({ message: 'User updated successfully', data: updated });
});
