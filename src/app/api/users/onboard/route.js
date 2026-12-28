import { after } from 'next/server';
import { z } from 'zod';
import prisma from '@/lib/db';
import { requireUser } from '@/lib/auth';
import { sendSafely, sendWelcomeEmail } from '@/lib/email';
import { errorJson, formFields, handle, json, parseForm, parseValue } from '@/lib/http';
import { toOwnProfile } from '@/lib/mappers';
import { paymentsEnabled } from '@/lib/settings';
import { processProfileResume } from '@/lib/resumeParser';
import { toList } from '@/lib/skills';
import { optionalUrl } from '@/lib/validation';
import { blankToNull, isUniqueViolation, takenByOther } from '@/lib/users';
import { rateLimit } from '@/lib/rate-limit';
import { quietly, scoreMember } from '@/lib/aiMatch';

export const maxDuration = 60; // reads (AI, then rules) and stores the resume

const schema = z
  .object({
    fullName: z.string().max(255).optional(),
    firstName: z.string().max(120).optional(),
    lastName: z.string().max(120).optional(),
    designation: z.string().trim().min(1, 'Designation is required').max(255),
    currentCompany: z.string().optional(),
    company: z.string().optional(),
    // Required: digits with an optional +, spaces, dashes or brackets; 10–15 digits.
    phoneNumber: z
      .string({ required_error: 'Mobile number is required' })
      .trim()
      .min(1, 'Mobile number is required')
      .max(20, 'Phone number is too long')
      .refine((v) => /^\+?[\d\s()-]+$/.test(v) && /^\d{10,15}$/.test(v.replace(/\D/g, '')), 'Please enter a valid mobile number (10 to 15 digits).'),
    linkedinUrl: optionalUrl,
    location: z.string().max(255).optional(),
    skills: z.string().optional(),
  })
  .transform((b) => ({
    ...b,
    fullName: (b.fullName || `${b.firstName || ''} ${b.lastName || ''}`).trim(),
    currentCompany: (b.currentCompany || b.company || '').trim(),
  }))
  .refine((b) => b.fullName.length > 0, { message: 'Full name is required', path: ['fullName'] })
  .refine((b) => b.currentCompany.length > 0, { message: 'Company is required', path: ['currentCompany'] });

/**
 * Completes the profile after first login. The resume is uploaded first (/api/users/onboard/resume),
 * which fills in this form; it can also still be sent here (stored privately and parsed).
 */
export const POST = handle(async (request) => {
  const user = await requireUser(request);
  await rateLimit(`member-write:${user.id}`, 120, 15 * 60);
  const form = await parseForm(request);
  const fields = parseValue(formFields(form), schema);

  const phoneNumber = blankToNull(fields.phoneNumber);
  const linkedinUrl = fields.linkedinUrl;
  // The duplicate checks and the resume (read + private upload) run at the same time.
  const resume = form.get('resume');
  const hasResume = resume && typeof resume !== 'string' && resume.size > 0;
  // A resume is required: sent here, or uploaded on onboarding's first step (/api/users/onboard/resume).
  if (!hasResume && !user.resumeFileKey && !user.resumeFileUrl) {
    return errorJson(400, 'Please upload your resume first.', 'MISSING_FILE');
  }
  const [phoneTaken, linkedinTaken, resumeResult] = await Promise.all([
    phoneNumber && phoneNumber !== user.phoneNumber ? takenByOther('phoneNumber', phoneNumber, user.id) : false,
    linkedinUrl && linkedinUrl !== user.linkedinUrl ? takenByOther('linkedinUrl', linkedinUrl, user.id) : false,
    hasResume ? processProfileResume(user, resume).then((v) => ({ v }), (e) => ({ e })) : { v: { resumeParsed: true } },
  ]);
  if (phoneTaken) return errorJson(409, 'This mobile number is already registered by another member.', 'DUPLICATE_FIELD');
  if (linkedinTaken) return errorJson(409, 'This LinkedIn URL is already registered by another member.', 'DUPLICATE_FIELD');
  if (resumeResult.e) throw resumeResult.e;
  const resumeFields = resumeResult.v;

  const manualSkills = toList(fields.skills);
  try {
    const updated = await prisma.user.update({
      where: { id: user.id },
      data: {
        fullName: fields.fullName,
        designation: fields.designation,
        currentCompany: fields.currentCompany,
        phoneNumber,
        linkedinUrl,
        location: blankToNull(fields.location),
        ...resumeFields,
        ...(manualSkills.length && !resumeFields.skills ? { skills: manualSkills } : {}),
        // Newly approved invitees become regular members; legacy members and admins keep their role.
        ...(user.role === 'INVITED' ? { role: 'USER' } : {}),
      },
    });
    // The welcome email goes out after the answer, so the member isn't kept waiting for it.
    after(() => sendSafely(sendWelcomeEmail, updated.email, updated.fullName));
    after(quietly(() => scoreMember(updated.id))); // AI match scores for the new member
    return json(toOwnProfile(updated, await paymentsEnabled()));
  } catch (err) {
    if (isUniqueViolation(err)) return errorJson(409, 'This phone number or LinkedIn URL is already in use.', 'DUPLICATE_FIELD');
    throw err;
  }
});
