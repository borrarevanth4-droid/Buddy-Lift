/**
 * Members see two kinds of post: a Direct Referral (the poster forwards resumes themselves) and a
 * Job post (apply through its link or email). The database keeps the older three referral types;
 * PORTAL_SUBMISSION and INFORMATION_LEAD both show as a Job post. New job posts are saved as
 * PORTAL_SUBMISSION. Client-safe.
 */
export const JOB_POST = 'JOB_POST';
export const JOB_POST_TYPE = 'PORTAL_SUBMISSION'; // what a new Job post is saved as

/** 'DIRECT_VOUCHER' or 'JOB_POST' for any stored referral type. */
export const referralKind = (type) => (type === 'DIRECT_VOUCHER' ? 'DIRECT_VOUCHER' : JOB_POST);

export const KIND_LABEL = { DIRECT_VOUCHER: 'Direct Referral', [JOB_POST]: 'Job post' };
