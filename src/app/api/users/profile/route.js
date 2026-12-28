import { z } from 'zod';
import prisma from '@/lib/db';
import { requireUser } from '@/lib/auth';
import { errorJson, handle, json, parseJson } from '@/lib/http';
import { toOwnProfile } from '@/lib/mappers';
import { paymentsEnabled } from '@/lib/settings';
import { toList, withoutSkills } from '@/lib/skills';
import { optionalUrl } from '@/lib/validation';
import { blankToNull, isUniqueViolation, takenByOther } from '@/lib/users';
import { rateLimit } from '@/lib/rate-limit';
import { after } from 'next/server';
import { quietly, scoreMember } from '@/lib/aiMatch';

export const GET = handle(async (request) => {
  const user = await requireUser(request);
  return json({ data: toOwnProfile(user, await paymentsEnabled()) });
});

// Only these fields can be changed here; anything else in the body is ignored.
const schema = z.object({
  fullName: z.string().trim().min(1, 'Full name cannot be empty').max(255).optional(),
  phoneNumber: z.string().max(20, 'Phone number is too long').nullish(),
  designation: z.string().max(255).nullish(),
  currentCompany: z.string().max(255).nullish(),
  location: z.string().max(255).nullish(),
  linkedinUrl: optionalUrl,
  avatarUrl: optionalUrl,
  // The profile page sends skills as a JSON string: JSON.stringify([...]).
  skills: z.union([z.string(), z.array(z.string())]).nullish(),
  // Skills used before but not wanted for matching; same formats as skills.
  pastSkills: z.union([z.string(), z.array(z.string())]).nullish(),
  yearsOfExperience: z.coerce.number().int().min(0).max(60).nullish(),
});

export const PUT = handle(async (request) => {
  const user = await requireUser(request);
  await rateLimit(`member-write:${user.id}`, 120, 15 * 60);
  const raw = await request.clone().json().catch(() => ({}));
  const body = await parseJson(request, schema);

  const data = {};
  if (body.fullName !== undefined) data.fullName = body.fullName;
  if ('designation' in raw) data.designation = blankToNull(body.designation);
  if ('currentCompany' in raw) data.currentCompany = blankToNull(body.currentCompany);
  if ('location' in raw) data.location = blankToNull(body.location);
  if ('avatarUrl' in raw) data.avatarUrl = body.avatarUrl;
  if ('skills' in raw) data.skills = toList(body.skills).slice(0, 50);
  if ('skills' in raw || 'pastSkills' in raw) {
    // A skill is either current or past, never both; current wins.
    const past = 'pastSkills' in raw ? toList(body.pastSkills) : toList(user.pastSkills);
    data.pastSkills = withoutSkills(past, data.skills ?? toList(user.skills)).slice(0, 50);
  }
  if ('yearsOfExperience' in raw) data.yearsOfExperience = body.yearsOfExperience ?? null;

  if ('phoneNumber' in raw) {
    const phoneNumber = blankToNull(body.phoneNumber);
    // The mobile number is required (set at onboarding): it can be changed but not removed.
    if (!phoneNumber && user.resumeParsed) return errorJson(400, 'Mobile number is required.', 'VALIDATION_ERROR');
    if (phoneNumber &&phoneNumber !== user.phoneNumber && (await takenByOther('phoneNumber', phoneNumber, user.id))) {
      return errorJson(409, 'This mobile number is already registered by another member.', 'DUPLICATE_FIELD');
    }
    data.phoneNumber = phoneNumber;
  }
  if ('linkedinUrl' in raw) {
    const linkedinUrl = body.linkedinUrl;
    if (linkedinUrl && linkedinUrl !== user.linkedinUrl && (await takenByOther('linkedinUrl', linkedinUrl, user.id))) {
      return errorJson(409, 'This LinkedIn URL is already registered by another member.', 'DUPLICATE_FIELD');
    }
    data.linkedinUrl = linkedinUrl;
  }

  try {
    const updated = await prisma.user.update({ where: { id: user.id }, data });
    after(quietly(() => scoreMember(updated.id))); // only pairs whose profile facts changed are sent to the AI
    const profile = toOwnProfile(updated, await paymentsEnabled());
    return json({ message: 'Profile updated successfully', data: profile, ...profile });
  } catch (err) {
    if (isUniqueViolation(err)) return errorJson(409, 'This phone number or LinkedIn URL is already in use.', 'DUPLICATE_FIELD');
    throw err;
  }
});
