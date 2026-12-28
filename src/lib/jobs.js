import { z } from 'zod';
import { canonicalSkill } from '@/lib/extract';
import { skillKey } from '@/lib/skillTaxonomy';
import { optionalCompany, optionalEmail, optionalText, optionalUrl, requiredText } from '@/lib/validation';
import { safeJobUrl } from '@/utils/jobLink';

/** The job's apply link: blank becomes null; anything else must be a real web address (never a wrong page). */
const optionalJobUrl = optionalUrl.refine((v) => v == null || safeJobUrl(v) !== '', 'That isn’t a working web link. Use the full address, e.g. https://careers.company.com/jobs/123');

export const WORK_TYPES = ['REMOTE', 'HYBRID', 'ONSITE'];
export const REFERRAL_TYPES = ['DIRECT_VOUCHER', 'PORTAL_SUBMISSION', 'INFORMATION_LEAD'];

// Older pages and data use the pre-2026 names.
const LEGACY_REFERRAL_TYPES = { INTERNAL: 'DIRECT_VOUCHER', DIRECT: 'PORTAL_SUBMISSION', EXTERNAL: 'INFORMATION_LEAD' };

const referralType = z
  .string()
  .transform((v) => {
    const upper = v.trim().toUpperCase();
    return LEGACY_REFERRAL_TYPES[upper] || upper;
  })
  .pipe(z.enum(REFERRAL_TYPES, { errorMap: () => ({ message: 'Choose Direct Referral or Job post' }) }));

const workType = z
  .string()
  .transform((v) => v.trim().toUpperCase())
  .pipe(z.enum(WORK_TYPES, { errorMap: () => ({ message: 'Work type must be Remote, Hybrid or Onsite' }) }));

export const createJobSchema = z.object({
  title: requiredText('Job title is required'),
  companyName: optionalCompany,
  companyLogoUrl: optionalUrl,
  location: optionalText(),
  workType: workType.default('REMOTE'),
  referralType: referralType.default('DIRECT_VOUCHER'),
  externalJobUrl: optionalJobUrl,
  contactEmail: optionalEmail,
  salaryRange: optionalText(),
  experienceRange: optionalText(),
  jobDescription: optionalText(20000),
  // Skills the poster added on the form. Combined with the skills read from the description.
  skills: z
    .array(z.string().trim().min(1).max(50, 'A skill can be at most 50 characters'))
    .max(30, 'Add at most 30 skills')
    .optional()
    .default([]),
});

/**
 * The poster's own skills first (required), then the ones read from the description; a skill the
 * description lists as "nice to have" stays there unless the poster added it.
 */
export function withPosterSkills(reqs, posterSkills) {
  // Shown as the poster wrote it ("Splunk"), with the dictionary's capitals when it's the same word
  // ("python" → "Python"). Duplicates are judged by meaning: "Splunk" also covers a "Prometheus" the
  // description gave (the dictionary groups monitoring tools).
  const keyOf = (s) => canonicalSkill(s).toLowerCase();
  const seen = new Set();
  const required = [];
  for (const raw of posterSkills || []) {
    const typed = String(raw).replace(/\s+/g, ' ').trim();
    const canonical = canonicalSkill(typed);
    const name = canonical.toLowerCase() === typed.toLowerCase() ? canonical : typed;
    if (name && !seen.has(keyOf(name))) { seen.add(keyOf(name)); required.push(name); }
  }
  if (!required.length) return reqs;
  for (const s of reqs.required) if (!seen.has(keyOf(s))) { seen.add(keyOf(s)); required.push(s); }
  return { ...reqs, required, preferred: reqs.preferred.filter((s) => !seen.has(keyOf(s))) };
}

export const updateJobSchema = z.object({
  title: z.string().trim().min(1, 'Job title is required').max(255).optional(),
  companyName: optionalCompany.optional(),
  companyLogoUrl: optionalUrl.optional(),
  location: optionalText().optional(),
  workType: workType.optional(),
  referralType: referralType.optional(),
  externalJobUrl: optionalJobUrl.optional(),
  contactEmail: optionalEmail.optional(),
  salaryRange: optionalText().optional(),
  experienceRange: optionalText().optional(),
  jobDescription: optionalText(20000).optional(),
  isActive: z.boolean().optional(),
  // The poster's own skills; when left out, the job's current required skills are kept.
  skills: z.array(z.string().trim().min(1).max(50)).max(30).optional(),
});

export const isBlank = (v) => v == null || String(v).trim() === '';

/**
 * Stored form of extracted requirements (lib/extract.js): required skills, all skills shown as
 * tags, minimum years, and the lower-case skill keys the feed searches (GIN-indexed).
 */
export function jobSkillFields(reqs) {
  const all = [...reqs.required, ...reqs.preferred];
  // Both the name as stored and its dictionary name ("splunk" and "prometheus"), so members whose
  // skills were canonicalised still find the job.
  const keys = all.flatMap((s) => [skillKey(s), skillKey(canonicalSkill(s))]);
  return { skillsRequired: reqs.required, tags: all, minExperience: reqs.minYears, skillKeys: [...new Set(keys)] };
}
