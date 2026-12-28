import prisma from '@/lib/db';
import { requireUser } from '@/lib/auth';
import { errorJson, handle, json, parseId, parseJson } from '@/lib/http';
import { extractJobRequirements } from '@/lib/extract';
import { jobSkillFields, updateJobSchema, withPosterSkills } from '@/lib/jobs';
import { toList } from '@/lib/skills';
import { posterSelect, toJobView } from '@/lib/mappers';
import { rateLimit } from '@/lib/rate-limit';
import { after } from 'next/server';
import { quietly, scoreJob } from '@/lib/aiMatch';

/** A single job. Members only, and without other members' applications (both were exposed before). */
export const GET = handle(async (request, { params }) => {
  await requireUser(request);
  const id = parseId((await params).id, 'Job not found.');
  const job = await prisma.job.findUnique({ where: { id }, include: { postedBy: { select: posterSelect } } });
  if (!job) return errorJson(404, 'Job not found.', 'JOB_NOT_FOUND');
  return json({ data: toJobView(job) });
});

const ownJobSelect = { postedById: true, title: true, jobDescription: true, experienceRange: true, externalJobUrl: true };

/** { job } for the owner, or { denied } with the error response. */
async function ownJob(id, userId) {
  const job = await prisma.job.findUnique({ where: { id }, select: ownJobSelect });
  if (!job) return { denied: errorJson(404, 'Job not found.', 'JOB_NOT_FOUND') };
  if (job.postedById !== userId) return { denied: errorJson(403, 'You can only change your own job posts.', 'FORBIDDEN') };
  return { job };
}

/**
 * Edit a job (owner only). Only known fields with valid values are written. When the title,
 * description or experience changes, the skills and experience used for matching are re-read.
 */
export const PUT = handle(async (request, { params }) => {
  const user = await requireUser(request);
  await rateLimit(`member-write:${user.id}`, 120, 15 * 60);
  const id = parseId((await params).id, 'Job not found.');
  const { job: current, denied } = await ownJob(id, user.id);
  if (denied) return denied;
  const data = await parseJson(request, updateJobSchema);
  if (data.title !== undefined || data.jobDescription !== undefined || data.experienceRange !== undefined) {
    const merged = { ...current, ...data };
    // The required skills the job already has (the poster's own come first) are kept: the edit form
    // doesn't send them, and re-reading only the description used to drop the ones added by hand.
    const posterSkills = data.skills ?? toList(current.skillsRequired);
    Object.assign(data, jobSkillFields(withPosterSkills(
      extractJobRequirements({ title: merged.title, description: merged.jobDescription, experienceRange: merged.experienceRange }),
      posterSkills,
    )));
  } else if (data.skills !== undefined) {
    Object.assign(data, jobSkillFields(withPosterSkills(
      extractJobRequirements({ title: current.title, description: current.jobDescription, experienceRange: current.experienceRange }),
      data.skills,
    )));
  }
  delete data.skills;

  const job = await prisma.job.update({ where: { id }, data, include: { postedBy: { select: posterSelect } } });
  // A new link answers "link expired" reports about the old one.
  if (data.externalJobUrl !== undefined && data.externalJobUrl !== current.externalJobUrl) {
    await prisma.jobLinkReport.deleteMany({ where: { jobId: id } });
  }
  after(quietly(() => scoreJob(id))); // re-score only if the edit changed what the AI sees
  const view = toJobView(job);
  return json({ message: 'Job updated successfully', data: view, ...view });
});

/**
 * Close a job (owner only). A soft close: applicants keep their application history.
 * (v2 deleted the job, which also deleted every application to it.)
 */
export const DELETE = handle(async (request, { params }) => {
  const user = await requireUser(request);
  await rateLimit(`member-write:${user.id}`, 120, 15 * 60);
  const id = parseId((await params).id, 'Job not found.');
  const { denied } = await ownJob(id, user.id);
  if (denied) return denied;
  await prisma.job.update({ where: { id }, data: { isActive: false } });
  return json({ message: 'Job closed successfully' });
});
