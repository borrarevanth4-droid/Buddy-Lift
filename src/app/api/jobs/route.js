import prisma from '@/lib/db';
import { requireUser } from '@/lib/auth';
import { extractJobRequirements } from '@/lib/extract';
import { errorJson, handle, json, pagination, parseJson } from '@/lib/http';
import { createJobSchema, isBlank, jobSkillFields, withPosterSkills } from '@/lib/jobs';
import { posterSelect, toJobView } from '@/lib/mappers';
import { feedMatch, memberContext, searchKeys } from '@/lib/matching';
import { rateLimit } from '@/lib/rate-limit';
import { logUser } from '@/lib/userLog';

/** "For you" scores at most this many of the newest skill-matching jobs, then sorts them by score. */
/** The feed sends the start of each description (enough for the card); the job panel loads the rest. */
const FEED_DESCRIPTION_CHARS = 400;
const trimDescription = (view) => {
  const d = view.jobDescription;
  if (!d || d.length <= FEED_DESCRIPTION_CHARS) return view;
  return { ...view, jobDescription: `${d.slice(0, FEED_DESCRIPTION_CHARS).trimEnd()}…`, descriptionTruncated: true };
};
const FOR_YOU_CANDIDATES = 300;

/**
 * Feed: active jobs, excluding the member's own posts and jobs they already applied to, each with
 * a match score and insight. Members only.
 *
 * ?view=for-you (default): only jobs sharing a skill with the member, found through the GIN index
 * on jobs.skillKeys (no scan of every job), best match first. Members without skills get the
 * newest jobs instead. ?view=all: every job, newest first.
 * The response header X-Feed-View says which one was served.
 */
export const GET = handle(async (request) => {
  const user = await requireUser(request);
  const url = new URL(request.url);
  const { skip, limit } = pagination(url, { defaultLimit: 50, maxLimit: 100 });

  const where = {
    isActive: true,
    postedById: { not: user.id },
    postedBy: { deletedAt: null },
    applications: { none: { applicantId: user.id } },
  };
  const workType = url.searchParams.get('workType');
  if (workType) where.workType = workType.toUpperCase();
  const search = url.searchParams.get('search')?.trim();
  if (search) {
    where.OR = [
      { title: { contains: search, mode: 'insensitive' } },
      { companyName: { contains: search, mode: 'insensitive' } },
      { jobDescription: { contains: search, mode: 'insensitive' } },
    ];
  }

  const member = memberContext(user);
  const keys = url.searchParams.get('view') === 'all' ? [] : searchKeys(member);
  const view = keys.length ? 'for-you' : 'all';
  const query = { where, include: { postedBy: { select: posterSelect } }, orderBy: { createdAt: 'desc' } };

  // Scored in memory (no AI): skills were extracted when each job was saved.
  const score = (job) => ({ ...trimDescription(toJobView(job)), ...feedMatch(member, job) });
  let feed;
  if (view === 'for-you') {
    where.skillKeys = { hasSome: keys };
    const candidates = await prisma.job.findMany({ ...query, take: FOR_YOU_CANDIDATES });
    feed = candidates
      .map(score)
      .sort((a, b) => (b.matchScore ?? -1) - (a.matchScore ?? -1) || new Date(b.createdAt) - new Date(a.createdAt))
      .slice(skip, skip + limit);
  } else {
    feed = (await prisma.job.findMany({ ...query, skip, take: limit })).map(score);
  }
  const res = json(feed);
  res.headers.set('X-Feed-View', view);
  return res;
});

/** Post a referral. Skills and the experience requirement are read from the description (no AI) and stored for matching. */
export const POST = handle(async (request) => {
  const poster = await requireUser(request);
  await rateLimit(`post-job:${poster.id}`, 30, 60 * 60);
  const body = await parseJson(request, createJobSchema);
  const { referralType } = body;

  // Direct vouchers and portal submissions are for the poster's own company.
  let companyName = body.companyName;
  if ((referralType === 'DIRECT_VOUCHER' || referralType === 'PORTAL_SUBMISSION') && !isBlank(poster.currentCompany)) {
    companyName = poster.currentCompany;
  }
  // Company name, job link and contact email are optional on every type of post.
  if (referralType === 'DIRECT_VOUCHER' && isBlank(body.jobDescription)) {
    return errorJson(400, 'A job description is required for Direct Vouchers.', 'MISSING_JOB_DESCRIPTION');
  }

  const reqs = withPosterSkills(
    extractJobRequirements({ title: body.title, description: body.jobDescription, experienceRange: body.experienceRange }),
    body.skills,
  );

  const job = await prisma.job.create({
    data: {
      title: body.title,
      companyName: companyName || '',
      companyLogoUrl: body.companyLogoUrl,
      location: body.location,
      workType: body.workType,
      referralType,
      externalJobUrl: body.externalJobUrl,
      contactEmail: body.contactEmail,
      salaryRange: body.salaryRange,
      experienceRange: body.experienceRange,
      jobDescription: body.jobDescription,
      ...jobSkillFields(reqs),
      postedById: poster.id,
    },
    include: { postedBy: { select: posterSelect } },
  });
  await logUser(poster.id, 'JOB_POSTED', { request, detail: job.companyName ? `${job.title} at ${job.companyName}` : job.title });
  const view = toJobView(job);
  return json({ ...view, data: view }, 201);
});

