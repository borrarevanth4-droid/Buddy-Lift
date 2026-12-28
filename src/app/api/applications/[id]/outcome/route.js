import { z } from 'zod';
import prisma from '@/lib/db';
import { recordEvent } from '@/lib/events';
import { requireUser } from '@/lib/auth';
import { loadParticipantApplication } from '@/lib/applications';
import { sendJobAchievementEmail, sendSafely } from '@/lib/email';
import { errorJson, handle, json, parseId, parseJson } from '@/lib/http';
import { rateLimit } from '@/lib/rate-limit';

const schema = z.object({
  outcome: z
    .string({ required_error: 'Outcome is required' })
    .transform((s) => s.trim().toUpperCase())
    .pipe(z.enum(['YES', 'NO'], { errorMap: () => ({ message: 'Outcome must be YES or NO' }) })),
});

/** The applicant reports whether they got the job (YES → JOB_ACHIEVED, NO → NOT_SELECTED). */
export const PATCH = handle(async (request, { params }) => {
  const user = await requireUser(request);
  await rateLimit(`member-write:${user.id}`, 120, 15 * 60);
  const id = parseId((await params).id, 'Application not found.');
  const { outcome } = await parseJson(request, schema);

  const { app, response } = await loadParticipantApplication(id, user.id, { job: { select: { id: true, title: true, companyName: true, referralType: true, location: true } } });
  if (response) return response;
  if (app.applicantId !== user.id) return errorJson(403, 'Only the applicant can report the outcome.', 'FORBIDDEN');

  const status = outcome === 'YES' ? 'JOB_ACHIEVED' : 'NOT_SELECTED';
  await prisma.application.update({ where: { id }, data: { status } });
  if (app.status !== status) await recordEvent('OUTCOME_REPORTED', { user, job: app.job });
  if (status === 'JOB_ACHIEVED' && app.status !== 'JOB_ACHIEVED') {
    await sendSafely(sendJobAchievementEmail, user.email, user.fullName, app.job.title, app.job.companyName);
  }
  return json({ message: 'Outcome recorded', data: { id, status } });
});
