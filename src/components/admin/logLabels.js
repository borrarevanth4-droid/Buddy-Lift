// Activity log: label and text colour per action (lib/userLog.js writes them).
const GOOD = 'text-forest';
const BAD = 'text-rose-600 dark:text-rose-400';

export const LOG_LABELS = {
  LOGIN: ['Signed in', GOOD],
  LOGIN_FAILED: ['Sign-in failed', BAD],
  LOGOUT: ['Signed out', ''],
  PASSWORD_SET: ['Set a password', GOOD],
  PASSWORD_RESET: ['Reset password', GOOD],
  PASSWORD_RESET_REQUESTED: ['Asked for a password reset code', ''],
  PAID: ['Paid for membership', GOOD],
  JOB_POSTED: ['Posted a job', ''],
  APPLIED: ['Applied to a job', ''],
  ADMIN_APPROVED: ['Approved', GOOD],
  ADMIN_REJECTED: ['Rejected', BAD],
  ADMIN_BLOCKED: ['Blocked', BAD],
  ADMIN_UNBLOCKED: ['Unblocked', ''],
  ADMIN_LEGACY_ON: ['Made a legacy member', ''],
  ADMIN_LEGACY_OFF: ['Legacy status removed', ''],
  ADMIN_FREE_YEAR: ['Given a free year', ''],
  ADMIN_PRICE: ['Price changed', ''],
  ADMIN_SETUP_LINK: ['Sent a set-password email', ''],
  ADMIN_REMOVED: ['Removed from BuddyLift', BAD],
  ADMIN_RESTORED: ['Restored to BuddyLift', GOOD],
  AUTO_APPROVED: ['Let in automatically (approval off)', GOOD],
  EMAIL_SENT: ['Email sent', ''],
  EMAIL_FAILED: ['Email failed', BAD],
  EMAIL_NOT_SENT: ['Email not sent', 'text-amber-600 dark:text-amber-400'],
  ADMIN_ADDED: ['Added by an admin', GOOD],
  ADMIN_ACTED: ['Admin action', ''],
  ADMIN_COUPON_CREATED: ['Created a coupon', ''],
  ADMIN_COUPON_PAUSED: ['Paused a coupon', ''],
  ADMIN_COUPON_RESUMED: ['Resumed a coupon', ''],
  ADMIN_IMPORTED: ['Imported members', ''],
  ADMIN_INVITED: ['Sent an invitation', ''],
};

export const logLabel = (action) => LOG_LABELS[action] || [action, ''];
