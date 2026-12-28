/**
 * Response mappers: every API response goes through one of these, never a raw database row, so a
 * new column (password hash, storage key, another member's phone) can't leak by accident.
 */
import { canRenewNow, hasActiveMembership } from '@/lib/membership';
import { toList } from '@/lib/skills';
import { initialsAvatar } from '@/utils/avatar';

/** The public face of a member, shown on job cards. Never email or phone. */
export const posterSelect = {
  id: true,
  fullName: true,
  avatarUrl: true,
  designation: true,
  currentCompany: true,
  linkedinUrl: true,
};

export function toPoster(user) {
  if (!user) return null;
  return {
    id: user.id,
    fullName: user.fullName,
    avatarUrl: user.avatarUrl,
    designation: user.designation,
    currentCompany: user.currentCompany,
    linkedinUrl: user.linkedinUrl,
  };
}

export function toJobView(job) {
  return {
    id: job.id,
    title: job.title,
    companyName: job.companyName,
    companyLogoUrl: job.companyLogoUrl,
    location: job.location,
    workType: job.workType,
    referralType: job.referralType,
    externalJobUrl: job.externalJobUrl,
    contactEmail: job.contactEmail ?? null,
    applyClickCount: job.applyClickCount,
    salaryRange: job.salaryRange,
    experienceRange: job.experienceRange,
    jobDescription: job.jobDescription,
    tags: toList(job.tags),
    skillsRequired: toList(job.skillsRequired),
    minExperience: job.minExperience,
    isActive: job.isActive,
    postedById: job.postedById,
    postedBy: job.postedBy ? toPoster(job.postedBy) : undefined,
    createdAt: job.createdAt,
    updatedAt: job.updatedAt,
  };
}

/** The member's own profile. */
/**
 * Membership details for the member's own screens. With payments switched off nothing about
 * membership or payment is shown: everyone counts as active and there is no expiry or renewal.
 */
function membershipFields(user, paymentsOn) {
  if (!paymentsOn) return { membershipExpiry: null, membershipActive: true, canRenew: false };
  return { membershipExpiry: user.membershipExpiry, membershipActive: hasActiveMembership(user), canRenew: canRenewNow(user) };
}

/** `paymentsOn` is lib/settings paymentsEnabled(). */
export function toOwnProfile(user, paymentsOn = true) {
  return {
    id: user.id,
    email: user.email,
    fullName: user.fullName,
    avatarUrl: user.avatarUrl,
    phoneNumber: user.phoneNumber,
    designation: user.designation,
    currentCompany: user.currentCompany,
    location: user.location,
    linkedinUrl: user.linkedinUrl,
    skills: toList(user.skills),
    pastSkills: toList(user.pastSkills),
    // Original file name for display; the file itself is only reachable through the API.
    resumeFileUrl: user.resumeFileKey ? user.resumeFileUrl : user.resumeFileUrl ? 'resume.pdf' : null,
    resumeParsed: user.resumeParsed,
    yearsOfExperience: user.yearsOfExperience,
    isLegacyMember: user.isLegacyMember,
    isEliteMember: user.isEliteMember,
    ...membershipFields(user, paymentsOn),
    invitationCode: user.invitationCode,
    invitedByCode: user.invitedByCode,
    isVerified: user.isVerified,
    role: user.role,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
  };
}

/** The user object returned by login/reset (v2 shape). */
export function toSessionUser(user, paymentsOn = true) {
  return {
    id: user.id,
    email: user.email,
    fullName: user.fullName,
    role: user.role,
    avatarUrl: user.avatarUrl,
    designation: user.designation,
    currentCompany: user.currentCompany,
    isLegacyMember: user.isLegacyMember,
    isEliteMember: user.isEliteMember,
    ...membershipFields(user, paymentsOn),
    resumeParsed: user.resumeParsed,
  };
}

/** Applicant details shown to the referrer of their application. */
export const applicantSelect = {
  id: true,
  fullName: true,
  email: true,
  avatarUrl: true,
  designation: true,
  currentCompany: true,
  linkedinUrl: true,
};

/** A full application, only ever returned to its applicant or referrer. */
export function toApplicationView(app) {
  return {
    id: app.id,
    jobId: app.jobId,
    applicantId: app.applicantId,
    referrerId: app.referrerId,
    status: app.status,
    aiMatchPercentage: app.aiMatchPercentage,
    aiMissingSkills: toList(app.aiMissingSkills),
    aiStrongSkills: toList(app.aiStrongSkills),
    aiInsightSummary: app.aiInsightSummary,
    experienceGap: app.experienceGap,
    externalApplyResponse: app.externalApplyResponse,
    hasResume: !!(app.resumeFileKey || app.resumeFileUrl),
    createdAt: app.createdAt,
    updatedAt: app.updatedAt,
    job: app.job ? toJobView(app.job) : undefined,
    applicant: app.applicant
      ? {
          id: app.applicant.id,
          fullName: app.applicant.fullName,
          email: app.applicant.email,
          avatarUrl: app.applicant.avatarUrl,
          designation: app.applicant.designation,
          currentCompany: app.applicant.currentCompany,
          linkedinUrl: app.applicant.linkedinUrl,
        }
      : undefined,
  };
}

export const applicationInclude = {
  job: { include: { postedBy: { select: posterSelect } } },
  applicant: { select: applicantSelect },
};

/** Activity tracker step: Applied → Selected / Rejected (the two-step tracker on the Activity page). */
export function trackerStep(status) {
  if (status === 'SELECTED') return { currentStep: 1, stepStatus: 'selected' };
  if (status === 'REJECTED') return { currentStep: 1, stepStatus: 'rejected' };
  return { currentStep: 0, stepStatus: 'applied' };
}

export function formatAppliedDate(date) {
  return new Date(date).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

export function avatarFallback(name, fallback = 'U') {
  return initialsAvatar(name, fallback);
}
