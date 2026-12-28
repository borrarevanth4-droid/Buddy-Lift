import { requireUser } from '@/lib/auth';
import { loadParticipantApplication } from '@/lib/applications';
import { errorJson, handle, parseId } from '@/lib/http';
import { getFile, getLegacyResume } from '@/lib/storage';

/**
 * The resume attached to an application, streamed to its applicant or referrer only. (v2 redirected
 * to a public Cloudinary URL that anyone holding the link could open.)
 */
export const GET = handle(async (request, { params }) => {
  const user = await requireUser(request);
  const id = parseId((await params).id, 'Application not found.');
  const { app, response } = await loadParticipantApplication(id, user.id, {
    applicant: { select: { resumeFileKey: true, resumeFileUrl: true } },
  });
  if (response) return response;
  // A click on "Apply on company site" only counts the click: the member applied elsewhere and
  // shared nothing with the poster, so no resume is served (same answer as a missing one).
  if (app.status === 'CLICKED_APPLY') return errorJson(404, 'No resume is available for this application.', 'NO_RESUME');

  // The application's own resume first, then the applicant's profile resume (as v2 did).
  let bytes = null;
  if (app.resumeFileKey) bytes = await getFile(app.resumeFileKey);
  else if (app.resumeFileUrl) bytes = await getLegacyResume(app.resumeFileUrl);
  else if (app.applicant.resumeFileKey) bytes = await getFile(app.applicant.resumeFileKey);
  else if (app.applicant.resumeFileUrl) bytes = await getLegacyResume(app.applicant.resumeFileUrl);
  if (!bytes) return errorJson(404, 'No resume is available for this application.', 'NO_RESUME');

  return new Response(Buffer.from(bytes), {
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `inline; filename="resume-${id}.pdf"`,
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  });
});
