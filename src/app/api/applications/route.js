import prisma from '@/lib/db';
import { recordEvent } from '@/lib/events';
import { requireUser } from '@/lib/auth';
import { errorJson, handle, json, pagination, parseForm, parseJson } from '@/lib/http';
import { extractResumeProfile } from '@/lib/extract';
import { applicationInclude, toApplicationView } from '@/lib/mappers';
import { jobRequirements, memberContext, scoreMatch } from '@/lib/matching';
import { parsePdfText, readResumeUpload } from '@/lib/pdf';
import { rateLimit } from '@/lib/rate-limit';
import { mergeSkills, toList, withoutSkills } from '@/lib/skills';
import { putFile, resumeKey } from '@/lib/storage';
import { z } from 'zod';
import { logUser } from '@/lib/userLog';
import { isUniqueViolation } from '@/lib/users';

export const maxDuration = 30; // PDF parsing of the uploaded resume

/**
 * The member's applications: ?type=outgoing (default, ones they made) or ?type=incoming (to their
 * jobs). Never every application in the system, which is what v2 returned without a type.
 */
export const GET = handle(async (request) => {
  const user = await requireUser(request);
  const url = new URL(request.url);
  const { page, limit, skip } = pagination(url);
  const type = url.searchParams.get('type') === 'incoming' ? 'incoming' : 'outgoing';

  const where = type === 'incoming' ? { referrerId: user.id } : { applicantId: user.id };
  const status = url.searchParams.get('status');
  if (status) where.status = status.toUpperCase();

  const [applications, total] = await Promise.all([
    prisma.application.findMany({ where, include: applicationInclude, orderBy: { createdAt: 'desc' }, skip, take: limit }),
    prisma.application.count({ where }),
  ]);
  return json({ data: applications.map(toApplicationView), pagination: { page, limit, total, pages: Math.ceil(total / limit) } });
});

const jsonSchema = z.object({ jobId: z.string().min(1, 'Job ID is required') });

/** Apply to a job, with a resume (multipart) that is stored privately and scored against the job. */
export const POST = handle(async (request) => {
  const applicant = await requireUser(request);
  await rateLimit(`apply:${applicant.id}`, 60, 60 * 60);

  let jobId;
  let resume = null;
  if ((request.headers.get('content-type') || '').includes('multipart/form-data')) {
    const form = await parseForm(request);
    jobId = typeof form.get('jobId') === 'string' ? form.get('jobId') : null;
    resume = form.get('resume');
    if (resume && (typeof resume === 'string' || resume.size === 0)) resume = null;
  } else {
    ({ jobId } = await parseJson(request, jsonSchema));
  }
  if (!jobId) return errorJson(400, 'Job ID is required.', 'MISSING_JOB_ID');

  const job = await prisma.job.findUnique({ where: { id: jobId } });
  if (!job) return errorJson(404, 'Job not found.', 'JOB_NOT_FOUND');
  if (job.postedById === applicant.id) return errorJson(400, 'You cannot apply to your own referral.', 'OWN_JOB');
  if (!job.isActive) return errorJson(400, 'This referral is closed.', 'JOB_CLOSED');
  if (await prisma.application.findFirst({ where: { jobId, applicantId: applicant.id }, select: { id: true } })) {
    return errorJson(409, 'You have already applied to this job.', 'ALREADY_APPLIED');
  }

  // Score the attached resume plus the profile against the job (same scorer as the feed).
  let resumeFileKey = null;
  let skills = toList(applicant.skills);
  let years = applicant.yearsOfExperience ?? null;
  if (resume) {
    const bytes = await readResumeUpload(resume);
    const fromResume = extractResumeProfile(await parsePdfText(bytes));
    skills = withoutSkills(mergeSkills(skills, fromResume.skills), toList(applicant.pastSkills));
    years = fromResume.yearsOfExperience ?? years;
    resumeFileKey = resumeKey('applications');
    await putFile(resumeFileKey, bytes);
  }
  const match = scoreMatch(memberContext({ skills, designation: applicant.designation, yearsOfExperience: years, location: applicant.location }), jobRequirements(job));

  let application;
  try {
    application = await prisma.application.create({
    data: {
      jobId,
      applicantId: applicant.id,
      referrerId: job.postedById,
      status: 'APPLIED',
      resumeFileKey,
      // Column names are older than the scorer; they hold its score (lib/matching.js).
      aiMatchPercentage: match.score,
      aiMissingSkills: match.missingSkills,
      experienceGap: match.experienceNote,
    },
    include: applicationInclude,
  });
  } catch (err) {
    // Two requests at once (a double tap): the database allows one application per job and member.
    if (isUniqueViolation(err)) return errorJson(409, 'You have already applied to this job.', 'ALREADY_APPLIED');
    throw err;
  }
  await logUser(applicant.id, 'APPLIED', { request, detail: job.companyName ? `${job.title} at ${job.companyName}` : job.title });
  await recordEvent('APPLIED', { user: applicant, job, years });
  return json({ data: toApplicationView(application), message: 'Application submitted successfully' }, 201);
});
