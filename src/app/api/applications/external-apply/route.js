import { z } from 'zod';
import prisma from '@/lib/db';
import { requireUser } from '@/lib/auth';
import { errorJson, handle, json, parseJson } from '@/lib/http';
import { toApplicationView } from '@/lib/mappers';
import { rateLimit } from '@/lib/rate-limit';
import { isUniqueViolation } from '@/lib/users';

const schema = z.object({ jobId: z.string().min(1, 'Job ID is required') });

/** Records an "Apply on company site" click for a portal/lead job and counts it once per member. */
export const POST = handle(async (request) => {
  const user = await requireUser(request);
  await rateLimit(`member-write:${user.id}`, 120, 15 * 60);
  const { jobId } = await parseJson(request, schema);

  const job = await prisma.job.findUnique({ where: { id: jobId }, select: { id: true, postedById: true, isActive: true } });
  if (!job) return errorJson(404, 'Job not found.', 'JOB_NOT_FOUND');
  if (job.postedById === user.id) return errorJson(400, 'You cannot apply to your own referral.', 'OWN_JOB');

  const existing = await prisma.application.findFirst({ where: { jobId, applicantId: user.id } });
  if (existing) return json({ message: 'Already applied', data: toApplicationView(existing) });

  let application;
  try {
    application = await prisma.$transaction(async (tx) => {
      const created = await tx.application.create({
        data: { jobId, applicantId: user.id, referrerId: job.postedById, status: 'CLICKED_APPLY' },
      });
      await tx.job.update({ where: { id: jobId }, data: { applyClickCount: { increment: 1 } } });
      return created;
    });
  } catch (err) {
    if (!isUniqueViolation(err)) throw err; // a second click at the same moment: counted once
    const again = await prisma.application.findFirst({ where: { jobId, applicantId: user.id } });
    return json({ message: 'Already applied', data: toApplicationView(again) });
  }
  return json({ message: 'External application recorded', data: toApplicationView(application) });
});
