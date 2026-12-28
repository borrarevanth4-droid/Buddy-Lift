import prisma from '@/lib/db';
import { requireAdmin } from '@/lib/auth';
import { handle, json } from '@/lib/http';

export const GET = handle(async (request) => {
  await requireAdmin(request);
  const feedback = await prisma.feedback.findMany({
    take: 500,
    include: { user: { select: { id: true, fullName: true, email: true } } },
    orderBy: { createdAt: 'desc' },
  });
  return json(
    feedback.map((f) => ({
      id: f.id,
      subject: f.subject,
      message: f.message,
      createdAt: f.createdAt,
      user: f.user,
      userFullName: f.user?.fullName,
      userEmail: f.user?.email,
    })),
  );
});
