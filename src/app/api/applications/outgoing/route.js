import prisma from '@/lib/db';
import { requireUser } from '@/lib/auth';
import { handle, json } from '@/lib/http';
import { avatarFallback, formatAppliedDate, posterSelect, trackerStep } from '@/lib/mappers';

/** The member's own applications, formatted for the Activity page's tracker. */
export const GET = handle(async (request) => {
  const user = await requireUser(request);
  const applications = await prisma.application.findMany({
    where: { applicantId: user.id },
    include: { job: { include: { postedBy: { select: posterSelect } } } },
    orderBy: { createdAt: 'desc' },
  });
  return json(
    applications.map((app) => ({
      id: app.id,
      status: app.status,
      jobId: app.jobId,
      companyLogo: app.job?.companyLogoUrl || avatarFallback(app.job?.companyName, 'C'),
      company: app.job?.companyName || 'Unknown Company',
      jobTitle: app.job?.title || 'Unknown Role',
      externalJobUrl: app.job?.externalJobUrl || null,
      referrerName: app.job?.postedBy?.fullName || 'Anonymous',
      jobClosed: app.job ? !app.job.isActive : false,
      appliedDate: formatAppliedDate(app.createdAt),
      ...trackerStep(app.status),
    })),
  );
});
