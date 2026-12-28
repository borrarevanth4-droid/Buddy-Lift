import { z } from 'zod';
import prisma from '@/lib/db';
import { requireUser } from '@/lib/auth';
import { badRequest, formFields, handle, json, parseForm, parseValue } from '@/lib/http';
import { rateLimit } from '@/lib/rate-limit';
import { recordEvent } from '@/lib/events';
import { MAX_OCR_TEXT, readProfileResume, readResumeText } from '@/lib/resumeParser';
import { toList } from '@/lib/skills';
import { after } from 'next/server';
import { quietly, scoreMember } from '@/lib/aiMatch';

export const maxDuration = 60; // PDF parsing and the AI reading

const ocrSchema = z.object({ ocrText: z.string().max(MAX_OCR_TEXT * 2).optional() });

/**
 * Onboarding, first step: the resume. Stores it privately, saves the skills and years read from it,
 * and returns the details it shows (name, mobile, company, role, city, LinkedIn) so the next step's
 * form is filled in. Nothing else on the profile changes here, and onboarding is not marked complete:
 * the member confirms the details on the next step (POST /api/users/onboard).
 *
 * A scanned resume has no text: the answer says textFound: false, the browser reads the pages with
 * OCR and sends that text back (ocrText, without the file) for the resume already stored.
 */
export const POST = handle(async (request) => {
  const user = await requireUser(request);
  await rateLimit(`resume:${user.id}`, 20, 60 * 60);
  const form = await parseForm(request);
  const upload = form.get('resume');

  let fields;
  let details;
  let textFound = true;
  let source;
  if (upload && typeof upload !== 'string') {
    const read = await readProfileResume(user, upload);
    const { resumeParsed: _done, ...rest } = read.fields; // set when the details are confirmed
    fields = rest;
    details = read.details;
    textFound = read.textFound;
    source = textFound ? read.source : null;
    await recordEvent('RESUME_UPLOADED', { user, years: fields.yearsOfExperience, location: details.location || user.location });
  } else {
    const { ocrText } = parseValue(formFields(form), ocrSchema);
    if (!user.resumeFileKey) throw badRequest('Please upload your resume first.', 'MISSING_FILE');
    const text = String(ocrText || '').slice(0, MAX_OCR_TEXT);
    if (!text.trim()) throw badRequest('Resume text is required.', 'VALIDATION_ERROR');
    const read = await readResumeText(user, text);
    fields = read.fields;
    details = read.details;
    source = read.source;
  }
  if (source) {
    await recordEvent('RESUME_EXTRACTED', { user, source, years: fields.yearsOfExperience, location: details.location || user.location });
  }

  const updated = await prisma.user.update({ where: { id: user.id }, data: fields });
  after(quietly(() => scoreMember(updated.id))); // resume changed: re-score (skipped until onboarding is done)
  return json({
    details,
    readBy: source || null,
    textFound,
    resumeFileUrl: updated.resumeFileUrl,
    skills: toList(updated.skills),
    yearsOfExperience: updated.yearsOfExperience,
  });
});
