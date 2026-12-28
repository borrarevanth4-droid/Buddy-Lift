import prisma from '@/lib/db';
import { requireAdmin } from '@/lib/auth';
import { handle, json } from '@/lib/http';

export const GET = handle(async (request) => {
  await requireAdmin(request);
  const [totalJobs, activeJobs, applicants, achievers] = await Promise.all([
    prisma.job.count(),
    prisma.job.count({ where: { isActive: true } }),
    prisma.application.groupBy({ by: ['applicantId'] }),
    // Distinct members who got a job (v2 counted applications, so one member could count twice).
    prisma.application.groupBy({ by: ['applicantId'], where: { status: 'JOB_ACHIEVED' } }),
  ]);
  return json({ totalJobs, activeJobs, totalApplicants: applicants.length, usersAchievedJob: achievers.length });
});
