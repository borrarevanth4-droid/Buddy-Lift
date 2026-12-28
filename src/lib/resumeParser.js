/**
 * Profile resume handling for onboarding and resume upload: validate the PDF, store it privately,
 * extract the text, read skills and years of experience from it, and merge the skills into the
 * profile. Onboarding also reads the member's details to fill in its form.
 *
 * The AI reads the resume first (lib/aiExtract.js); the plain rules (lib/extract.js,
 * lib/resumeDetails.js) fill anything it leaves out, and are the whole answer when AI is off.
 */
import { aiResumeProfile, mergeDetails } from '@/lib/aiExtract';
import { extractResumeProfile } from '@/lib/extract';
import { parsePdf, readResumeUpload } from '@/lib/pdf';
import { extractResumeDetails } from '@/lib/resumeDetails';
import { mergeSkills, toList, withoutSkills } from '@/lib/skills';
import { putFile, resumeKey } from '@/lib/storage';

/** Text shorter than this means a scanned (image) PDF: the browser reads it with OCR instead. */
export const MIN_RESUME_TEXT = 80;
export const MAX_OCR_TEXT = 30_000;

/**
 * Skills and years from resume text, merged with what the member already has.
 * ai: the AI reading (aiResumeProfile) or null; its skills add to the rules' and its years win.
 */
export function fieldsFromResumeText(user, text, ai = null) {
  const rules = extractResumeProfile(text);
  const profile = {
    skills: ai ? mergeSkills(ai.skills, rules.skills).slice(0, 40) : rules.skills,
    yearsOfExperience: ai?.yearsOfExperience ?? rules.yearsOfExperience,
  };
  return {
    // Skills the member moved to "past" stay there; a new resume doesn't bring them back.
    skills: withoutSkills(mergeSkills(toList(user.skills), profile.skills), toList(user.pastSkills)),
    // Keep what the member had if the resume doesn't show it (no dates, no "X years"); otherwise
    // unknown (null), never 0: 0 would tell them "you have 0 years" on every job that asks for some,
    // while unknown asks them to add their years instead.
    yearsOfExperience: profile.yearsOfExperience ?? user.yearsOfExperience ?? null,
  };
}

/**
 * Reads resume text with AI and rules → { fields, details, source }. source: 'ai' or 'rules'.
 */
export async function readResumeText(user, text, links = []) {
  const ai = await aiResumeProfile(text, links);
  return {
    fields: fieldsFromResumeText(user, text, ai),
    details: mergeDetails(extractResumeDetails(text, links), ai?.details),
    source: ai ? 'ai' : 'rules',
  };
}

/**
 * Stores and reads an uploaded resume. Returns { fields, details, textFound, source }: the user
 * fields to write, the profile details read from it, whether the PDF had text (false for a scan) and
 * who read it ('ai' or 'rules'). Throws a 400 for a missing, oversized or non-PDF file.
 */
export async function readProfileResume(user, upload) {
  const bytes = await readResumeUpload(upload);
  const key = resumeKey('profiles');
  // Reading the text and storing the file don't depend on each other, so they run together. Both
  // are awaited (allSettled), so neither error goes unhandled; an unreadable PDF still fails the request.
  const [parsed, stored] = await Promise.allSettled([parsePdf(bytes), putFile(key, bytes)]);
  if (parsed.status === 'rejected') throw parsed.reason;
  if (stored.status === 'rejected') throw stored.reason;
  const { text, links } = parsed.value;
  const textFound = text.replace(/\s+/g, '').length >= MIN_RESUME_TEXT;
  const read = textFound ? await readResumeText(user, text, links) : null;

  return {
    fields: {
      resumeFileKey: key,
      // Only the original file name is kept for display; the file itself is private.
      resumeFileUrl: typeof upload.name === 'string' && upload.name ? upload.name.slice(0, 255) : 'resume.pdf',
      resumeParsed: true,
      ...(read ? read.fields : fieldsFromResumeText(user, text)),
    },
    details: read ? read.details : extractResumeDetails(text, links),
    textFound,
    source: read ? read.source : 'rules',
  };
}

/** Returns the user fields to write. Throws a 400 for a missing, oversized or non-PDF file. */
export async function processProfileResume(user, upload) {
  return (await readProfileResume(user, upload)).fields;
}
