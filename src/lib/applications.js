import prisma from '@/lib/db';
import { errorJson } from '@/lib/http';

/**
 * Loads an application if the user is a participant, i.e. its applicant or its referrer (the job
 * poster). Everyone else gets the same 404, so ids can't be probed.
 * Returns { app } or { response }.
 */
export async function loadParticipantApplication(id, userId, include) {
  const app = await prisma.application.findUnique({ where: { id }, include });
  if (!app || (app.applicantId !== userId && app.referrerId !== userId)) {
    return { response: errorJson(404, 'Application not found.', 'APPLICATION_NOT_FOUND') };
  }
  return { app };
}

/**
 * Status changes a referrer can make: Shortlisted, Forwarded (SELECTED) or Not selected (REJECTED), and
 * they can change their answer later (the Activity page shows these as tick options). Applicant-reported
 * outcomes (JOB_ACHIEVED, NOT_SELECTED) and external clicks are not the referrer's to set, and an
 * application can't go back to APPLIED. (v2 accepted any of the four statuses in any order.)
 */
export const REFERRER_TRANSITIONS = {
  APPLIED: ['RESUME_SHORTLISTED', 'SELECTED', 'REJECTED'],
  RESUME_SHORTLISTED: ['SELECTED', 'REJECTED'],
  SELECTED: ['RESUME_SHORTLISTED', 'REJECTED'],
  REJECTED: ['RESUME_SHORTLISTED', 'SELECTED'],
};
