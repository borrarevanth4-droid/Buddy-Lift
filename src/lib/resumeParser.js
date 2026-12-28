/**
 * Profile resume handling for onboarding and resume upload: validate the PDF, store it privately,
 * extract the text, read skills and years of experience from it (lib/extract.js, no AI), and merge
 * the skills into the profile.
 */
import { extractResumeProfile } from '@/lib/extract';
import { parsePdfText, readResumeUpload } from '@/lib/pdf';
import { mergeSkills, toList, withoutSkills } from '@/lib/skills';
import { putFile, resumeKey } from '@/lib/storage';

/** Returns the user fields to write. Throws a 400 for a missing, oversized or non-PDF file. */
export async function processProfileResume(user, upload) {
  const bytes = await readResumeUpload(upload);
  const key = resumeKey('profiles');
  // Reading the text and storing the file don't depend on each other, so they run together. Both
  // are awaited (allSettled), so neither error goes unhandled; an unreadable PDF still fails the request.
  const [parsed, stored] = await Promise.allSettled([parsePdfText(bytes), putFile(key, bytes)]);
  if (parsed.status === 'rejected') throw parsed.reason;
  if (stored.status === 'rejected') throw stored.reason;
  const text = parsed.value;

  const profile = extractResumeProfile(text);
  return {
    resumeFileKey: key,
    // Only the original file name is kept for display; the file itself is private.
    resumeFileUrl: typeof upload.name === 'string' && upload.name ? upload.name.slice(0, 255) : 'resume.pdf',
    resumeParsed: true,
    // Skills the member moved to "past" stay there; a new resume doesn't bring them back.
    skills: withoutSkills(mergeSkills(toList(user.skills), profile.skills), toList(user.pastSkills)),
    // Keep what the member had if the resume doesn't show it (no dates, no "X years"); otherwise
    // unknown (null), never 0: 0 would tell them "you have 0 years" on every job that asks for some,
    // while unknown asks them to add their years instead.
    yearsOfExperience: profile.yearsOfExperience ?? user.yearsOfExperience ?? null,
  };
}
