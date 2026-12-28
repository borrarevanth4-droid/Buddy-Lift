import { z } from 'zod';
import prisma from '@/lib/db';
import { recordEvent } from '@/lib/events';
import { requireUser } from '@/lib/auth';
import { loadParticipantApplication, REFERRER_TRANSITIONS } from '@/lib/applications';
import { sendApplicationForwardedEmail, sendSafely } from '@/lib/email';
import { errorJson, handle, json, parseId, parseJson } from '@/lib/http';
import { rateLimit } from '@/lib/rate-limit';

const schema = z.object({
  status: z
    .string({ required_error: 'Status is required' })
    .transform((s) => s.trim().toUpperCase())
    .pipe(z.enum(['RESUME_SHORTLISTED', 'SELECTED', 'REJECTED'], { errorMap: () => ({ message: 'Status must be RESUME_SHORTLISTED, SELECTED or REJECTED' }) })),
});

/**
 * The referrer moves an application forward. The "forwarded to HR" email goes out on SELECTED;
 * in v2 it only fired on RESUME_SHORTLISTED, which the Activity page never sends, so it never went out.
 */
export const PATCH = handle(async (request, { params }) => {
  const user = await requireUser(request);
  await rateLimit(`member-write:${user.id}`, 120, 15 * 60);
  const id = parseId((await params).id, 'Application not found.');
  const { status } = await parseJson(request, schema);

  const { app, response } = await loadParticipantApplication(id, user.id, {
    applicant: { select: { id: true, email: true, fullName: true, yearsOfExperience: true, location: true } },
    job: { select: { id: true, title: true, companyName: true, referralType: true, location: true } },
  });
  if (response) return response;
  if (app.referrerId !== user.id) return errorJson(403, 'Only the job poster can update application status.', 'FORBIDDEN');
  if (!REFERRER_TRANSITIONS[app.status]?.includes(status)) {
    return errorJson(400, `This application can't move from ${app.status} to ${status}.`, 'INVALID_STATUS');
  }

  // Conditional update so a double click can't apply twice (or email twice).
  const { count } = await prisma.application.updateMany({ where: { id, status: app.status }, data: { status } });
  if (count === 0) return errorJson(409, 'This application was just updated. Please refresh.', 'CONFLICT');
  // Referrer workflow: sliced by the applicant's years and city.
  await recordEvent(status, { user: app.applicant, job: app.job });

  if (status === 'SELECTED') {
    await sendSafely(sendApplicationForwardedEmail, app.applicant.email, app.applicant.fullName, app.job.title, app.job.companyName, user.fullName);
  }
  return json({ message: 'Status updated', data: { id, status } });
});
