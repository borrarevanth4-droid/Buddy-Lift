/**
 * Workflow tracking: every step of the resume, job, matching, application and referrer workflows
 * writes one WorkflowEvent row, so the admin can count them by time, years of experience, location
 * and referral type (lib/workflowStats.js). Rows hold ids and slicing fields only, never text.
 */
import prisma from '@/lib/db';

/** The steps, in workflow order. The admin page shows them in this order. */
export const STAGES = {
  RESUME_UPLOADED: 'Resume uploaded',
  RESUME_EXTRACTED: 'Resume details read',
  JOB_EXTRACTED: 'Job post read (text/photo)',
  JOB_POSTED: 'Referral posted',
  MATCH_VIEWED: 'Match explained',
  APPLIED: 'Applied',
  RESUME_SHORTLISTED: 'Shortlisted by referrer',
  SELECTED: 'Forwarded by referrer',
  REJECTED: 'Rejected by referrer',
  OUTCOME_REPORTED: 'Outcome reported',
};

export const YEARS_BANDS = ['0-1', '1-3', '3-5', '5-8', '8+', 'unknown'];

/** Whole years → a band for slicing. */
export function yearsBand(years) {
  if (years == null || !Number.isFinite(Number(years))) return 'unknown';
  const y = Number(years);
  if (y < 1) return '0-1';
  if (y < 3) return '1-3';
  if (y < 5) return '3-5';
  if (y < 8) return '5-8';
  return '8+';
}

/** "hyderabad, telangana, india" → "Hyderabad"; "Remote (India)" → "Remote"; blank → "Unknown". */
export function cityOf(location) {
  const first = String(location || '').split(/[,/|;]| or /i)[0].replace(/\(.*?\)/g, '').replace(/\s+/g, ' ').trim();
  if (!first) return 'Unknown';
  if (/^remote\b|work from home|wfh/i.test(first)) return 'Remote';
  if (/^bangalore$/i.test(first)) return 'Bengaluru';
  if (/^gurgaon$/i.test(first)) return 'Gurugram';
  return first
    .slice(0, 60)
    .toLowerCase()
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

/**
 * Records one step. Never throws and never slows a request down on failure: tracking must not
 * break the workflow it measures.
 * user: { id, yearsOfExperience, location } (the member the step is about)
 * job:  { id, referralType, location } (optional)
 */
export async function recordEvent(stage, { user = null, job = null, source = null, years, location } = {}) {
  if (!STAGES[stage]) return;
  try {
    await prisma.workflowEvent.create({
      data: {
        stage,
        userId: user?.id ?? null,
        jobId: job?.id ?? null,
        yearsBand: yearsBand(years !== undefined ? years : user?.yearsOfExperience),
        location: cityOf(location !== undefined ? location : user?.location || job?.location),
        referralType: job?.referralType ?? null,
        source,
      },
    });
  } catch {
    console.error(`[events] could not record ${stage}`);
  }
}
