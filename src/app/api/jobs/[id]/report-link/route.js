import prisma from '@/lib/db';
import { requireUser } from '@/lib/auth';
import { errorJson, handle, json, parseId } from '@/lib/http';
import { rateLimit } from '@/lib/rate-limit';

/**
 * A member says the external job link (portal / lead) has expired. One report per member per job;
 * the poster then sees "Needs review" on the job in Manage Jobs. Reporters stay anonymous to the poster.
 */
export const POST = handle(async (request, { params }) => {
  const user = await requireUser(request);
  await rateLimit(`member-write:${user.id}`, 120, 15 * 60);
  const id = parseId((await params).id, 'Job not found.');
  const job = await prisma.job.findUnique({ where: { id }, select: { postedById: true, isActive: true, externalJobUrl: true } });
  if (!job || !job.isActive) return errorJson(404, 'Job not found.', 'JOB_NOT_FOUND');
  if (!job.externalJobUrl) return errorJson(400, 'This job has no external link to report.', 'NO_EXTERNAL_LINK');
  if (job.postedById === user.id) return errorJson(400, 'You cannot report your own job.', 'OWN_JOB');

  await prisma.jobLinkReport.upsert({
    where: { jobId_reporterId: { jobId: id, reporterId: user.id } },
    create: { jobId: id, reporterId: user.id },
    update: {},
  });
  return json({ message: 'Thanks for letting us know. The member who posted this job will check the link.' });
});

/** The poster confirms the link still works: clears the reports (and the "Needs review" flag). */
export const DELETE = handle(async (request, { params }) => {
  const user = await requireUser(request);
  await rateLimit(`member-write:${user.id}`, 120, 15 * 60);
  const id = parseId((await params).id, 'Job not found.');
  const job = await prisma.job.findUnique({ where: { id }, select: { postedById: true } });
  if (!job) return errorJson(404, 'Job not found.', 'JOB_NOT_FOUND');
  if (job.postedById !== user.id) return errorJson(403, 'You can only change your own job posts.', 'FORBIDDEN');

  await prisma.jobLinkReport.deleteMany({ where: { jobId: id } });
  return json({ message: 'Marked as reviewed.' });
});
