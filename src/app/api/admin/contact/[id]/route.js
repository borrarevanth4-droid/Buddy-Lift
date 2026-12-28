import { z } from 'zod';
import prisma from '@/lib/db';
import { requireAdmin } from '@/lib/auth';
import { errorJson, handle, json, parseId, parseJson } from '@/lib/http';

const schema = z.object({ read: z.boolean({ required_error: 'read is required' }) });

/** Mark a contact message as read or unread: body { read: boolean }. */
export const PATCH = handle(async (request, { params }) => {
  await requireAdmin(request);
  const id = parseId((await params).id, 'Message not found.');
  const { read } = await parseJson(request, schema);
  const found = await prisma.contactMessage.findUnique({ where: { id }, select: { id: true } });
  if (!found) return errorJson(404, 'Message not found.', 'NOT_FOUND');
  await prisma.contactMessage.update({ where: { id }, data: { readAt: read ? new Date() : null } });
  return json({ message: read ? 'Marked as read' : 'Marked as unread', id, isRead: read });
});
