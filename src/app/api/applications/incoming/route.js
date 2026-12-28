import prisma from '@/lib/db';
import { requireUser } from '@/lib/auth';
import { handle, json } from '@/lib/http';
import { applicantSelect, avatarFallback, formatAppliedDate, trackerStep } from '@/lib/mappers';

/** Applications to the member's jobs. Only the job's poster ever sees who applied. */
export const GET = handle(async (request) => {
  const user = await requireUser(request);
  const applications = await prisma.application.findMany({
    where: { referrerId: user.id },
    include: { job: { select: { title: true } }, applicant: { select: applicantSelect } },
    orderBy: { createdAt: 'desc' },
  });
  return json(
    applications.map((app) => ({
      id: app.id,
      status: app.status,
      jobTitle: app.job?.title || 'Unknown Role',
      appliedDate: formatAppliedDate(app.createdAt),
      matchPercentage: app.aiMatchPercentage || 0,
      hasResume: !!(app.resumeFileKey || app.resumeFileUrl),
      ...trackerStep(app.status),
      applicant: {
        name: app.applicant?.fullName || 'Anonymous',
        avatar: app.applicant?.avatarUrl || avatarFallback(app.applicant?.fullName),
        designation: app.applicant?.designation || 'Member',
        email: app.applicant?.email || '',
        linkedIn: app.applicant?.linkedinUrl || '',
      },
    })),
  );
});
