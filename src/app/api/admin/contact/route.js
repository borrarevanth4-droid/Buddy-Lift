import prisma from '@/lib/db';
import { requireAdmin } from '@/lib/auth';
import { handle, json } from '@/lib/http';

/** "Contact us" messages, newest first, with how many are unread. */
export const GET = handle(async (request) => {
  await requireAdmin(request);
  const messages = await prisma.contactMessage.findMany({ orderBy: { createdAt: 'desc' }, take: 200 });
  return json({
    unread: messages.filter((m) => !m.readAt).length,
    data: messages.map((m) => ({
      id: m.id,
      name: m.name,
      email: m.email,
      message: m.message,
      isMember: Boolean(m.userId),
      isRead: Boolean(m.readAt),
      createdAt: m.createdAt,
    })),
  });
});
