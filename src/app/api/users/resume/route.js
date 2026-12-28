import prisma from '@/lib/db';
import { recordEvent } from '@/lib/events';
import { requireUser } from '@/lib/auth';
import { errorJson, handle, json, parseForm } from '@/lib/http';
import { rateLimit } from '@/lib/rate-limit';
import { processProfileResume } from '@/lib/resumeParser';
import { toList } from '@/lib/skills';
import { getFile, getLegacyResume } from '@/lib/storage';
import { after } from 'next/server';
import { quietly, scoreMember } from '@/lib/aiMatch';

export const maxDuration = 60; // PDF parsing and the AI reading

/**
 * The signed-in member's own profile resume, streamed through the server (no public link). There is
 * no id in the URL, so nobody can ask for someone else's.
 */
export const GET = handle(async (request) => {
  const user = await requireUser(request);
  await rateLimit(`resume-view:${user.id}`, 60, 15 * 60);
  let bytes = null;
  if (user.resumeFileKey) bytes = await getFile(user.resumeFileKey);
  else if (user.resumeFileUrl) bytes = await getLegacyResume(user.resumeFileUrl);
  if (!bytes) return errorJson(404, 'No resume has been uploaded yet.', 'NO_RESUME');
  return new Response(Buffer.from(bytes), {
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': 'inline; filename="my-resume.pdf"',
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  });
});

/** Replaces the profile resume: stored privately, parsed, skills merged into the profile. */
export const POST = handle(async (request) => {
  const user = await requireUser(request);
  await rateLimit(`resume:${user.id}`, 20, 60 * 60);
  const form = await parseForm(request);
  const fields = await processProfileResume(user, form.get('resume'));
  const updated = await prisma.user.update({ where: { id: user.id }, data: fields });
  after(quietly(() => scoreMember(updated.id))); // new resume: re-score
  await recordEvent('RESUME_UPLOADED', { user: updated });
  return json({
    message: 'Resume uploaded and parsed.',
    resumeFileUrl: updated.resumeFileUrl,
    skills: toList(updated.skills),
    yearsOfExperience: updated.yearsOfExperience,
  });
});
