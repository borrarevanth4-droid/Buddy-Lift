import { z } from 'zod';
import prisma from '@/lib/db';
import { requireUser } from '@/lib/auth';
import { loadParticipantApplication, REFERRER_TRANSITIONS } from '@/lib/applications';
import { sendApplicationForwardedEmail, sendSafely } from '@/lib/email';
import { errorJson, handle, json, parseId, parseJson } from '@/lib/http';
import { applicationInclude, toApplicationView } from '@/lib/mappers';
import { rateLimit } from '@/lib/rate-limit';

/** One application, for its applicant or referrer only. */
export const GET = handle(async (request, { params }) => {
  const user = await requireUser(request);
  const id = parseId((await params).id, 'Application not found.');
  const { app, response } = await loadParticipantApplication(id, user.id, applicationInclude);
  if (response) return response;
  return json({ data: toApplicationView(app) });
});

const schema = z.object({ status: z.string().transform((s) => s.trim().toUpperCase()) });

/**
 * Status change by the referrer, same rules as PATCH /status. Nothing else is writable here: v2 let
 * the applicant overwrite their own AI match score and missing skills through this endpoint.
 */
export const PUT = handle(async (request, { params }) => {
  const user = await requireUser(request);
  await rateLimit(`member-write:${user.id}`, 120, 15 * 60);
  const id = parseId((await params).id, 'Application not found.');
  const { status } = await parseJson(request, schema);
  const { app, response } = await loadParticipantApplication(id, user.id, {
    applicant: { select: { email: true, fullName: true } },
    job: { select: { title: true, companyName: true } },
  });
  if (response) return response;
  if (app.referrerId !== user.id) return errorJson(403, 'Only the job poster can update an application.', 'FORBIDDEN');
  if (!REFERRER_TRANSITIONS[app.status]?.includes(status)) {
    return errorJson(400, `This application can't move from ${app.status} to ${status}.`, 'INVALID_STATUS');
  }

  const { count } = await prisma.application.updateMany({ where: { id, status: app.status }, data: { status } });
  if (count === 0) return errorJson(409, 'This application was just updated. Please refresh.', 'CONFLICT');
  if (status === 'SELECTED') {
    await sendSafely(sendApplicationForwardedEmail, app.applicant.email, app.applicant.fullName, app.job.title, app.job.companyName || 'the company', user.fullName);
  }
  const updated = await prisma.application.findUnique({ where: { id }, include: applicationInclude });
  return json({ message: 'Application updated successfully', data: toApplicationView(updated) });
});

/** The applicant withdraws their application. */
export const DELETE = handle(async (request, { params }) => {
  const user = await requireUser(request);
  await rateLimit(`member-write:${user.id}`, 120, 15 * 60);
  const id = parseId((await params).id, 'Application not found.');
  const { app, response } = await loadParticipantApplication(id, user.id);
  if (response) return response;
  if (app.applicantId !== user.id) return errorJson(403, 'You can only withdraw your own applications.', 'FORBIDDEN');
  await prisma.application.delete({ where: { id } });
  return json({ message: 'Application deleted successfully' });
});
