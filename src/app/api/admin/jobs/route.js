import prisma from '@/lib/db';
import { requireAdmin } from '@/lib/auth';
import { handle, json } from '@/lib/http';

/**
 * Admin → Jobs: every referral, newest first, with who posted it and when, and who applied and when.
 * Only what the admin needs to see the activity: names, emails, the job's title/company, statuses
 * and times. No resumes, phone numbers or match details (those stay between applicant and referrer).
 */
export const GET = handle(async (request) => {
  await requireAdmin(request);
  const jobs = await prisma.job.findMany({
    orderBy: { createdAt: 'desc' },
    take: 500,
    select: {
      id: true, title: true, companyName: true, location: true, isActive: true, createdAt: true,
      postedBy: { select: { id: true, fullName: true, email: true } },
      applications: {
        orderBy: { createdAt: 'desc' },
        select: {
          id: true, status: true, createdAt: true, updatedAt: true,
          applicant: { select: { id: true, fullName: true, email: true } },
        },
      },
    },
  });
  const person = (u) => (u ? { id: u.id, name: u.fullName || null, email: u.email } : null);
  return json({
    data: jobs.map((j) => ({
      id: j.id,
      title: j.title,
      company: j.companyName || null,
      location: j.location || null,
      isActive: j.isActive,
      postedAt: j.createdAt,
      postedBy: person(j.postedBy),
      applications: j.applications.map((a) => ({
        id: a.id,
        status: a.status,
        appliedAt: a.createdAt,
        updatedAt: a.updatedAt,
        applicant: person(a.applicant),
      })),
    })),
  });
});
