import prisma from '@/lib/db';
import { requireUser } from '@/lib/auth';
import { handle, json } from '@/lib/http';
import { toJobView } from '@/lib/mappers';

function postedAgo(date) {
  const minutes = Math.floor((Date.now() - new Date(date).getTime()) / (1000 * 60));
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.floor(hours / 24)}d ago`;
}

/**
 * The member's own posts (active and closed) with application counts, who applied (name and date
 * only; the poster is the referrer of every application here) and whether members reported the
 * external link as expired (needsReview).
 */
export const GET = handle(async (request) => {
  const user = await requireUser(request);
  const jobs = await prisma.job.findMany({
    where: { postedById: user.id },
    include: {
      _count: { select: { applications: true, linkReports: true } },
      applications: {
        select: { status: true, createdAt: true, applicant: { select: { fullName: true } } },
        orderBy: { createdAt: 'desc' },
        take: 50,
      },
    },
    orderBy: { createdAt: 'desc' },
  });
  return json(
    jobs.map((j) => ({
      ...toJobView(j),
      company: j.companyName,
      status: j.isActive ? 'Active' : 'Closed',
      postedAgo: postedAgo(j.createdAt),
      applicationCount: j._count.applications,
      applicants: j.applications.map((a) => ({ name: a.applicant.fullName, status: a.status, appliedAt: a.createdAt })),
      linkReportCount: j._count.linkReports,
      needsReview: j.isActive && j._count.linkReports > 0,
    })),
  );
});
