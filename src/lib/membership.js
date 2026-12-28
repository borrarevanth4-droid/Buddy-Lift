/**
 * Who may use BuddyLift: admins always; members with a membership that hasn't expired. A legacy member
 * whose free year hasn't started yet (it starts at their first login, see lib/login.js) counts as active.
 * Everyone else sees only the /membership page (pay or renew) until they pay.
 */
export function hasActiveMembership(user, now = new Date()) {
  if (!user) return false;
  if (user.role === 'ADMIN') return true;
  if (user.isLegacyMember && !user.membershipExpiry) return true;
  return Boolean(user.membershipExpiry && new Date(user.membershipExpiry) > now);
}

/**
 * For the admin Members list. Status: ACTIVE, EXPIRING (renewal window open), EXPIRED, NOT_STARTED
 * (legacy, free year starts at first login) or UNPAID (approved, never paid).
 * Type: LEGACY, PAID, FREE_CODE (100% off code), ADMIN_FREE (given by an admin) or NONE.
 */
export function membershipSummary(user, payments = { paidCount: 0, chargedPaise: 0 }, now = new Date()) {
  let status;
  if (user.isLegacyMember && !user.membershipExpiry) status = 'NOT_STARTED';
  else if (!user.membershipExpiry) status = 'UNPAID';
  else if (new Date(user.membershipExpiry) <= now) status = 'EXPIRED';
  else status = (new Date(user.membershipExpiry) - now) / 86_400_000 <= RENEW_WINDOW_DAYS ? 'EXPIRING' : 'ACTIVE';

  let type;
  if (user.isLegacyMember) type = 'LEGACY';
  else if (payments.chargedPaise > 0) type = 'PAID';
  else if (payments.paidCount > 0) type = 'FREE_CODE';
  else if (user.membershipExpiry) type = 'ADMIN_FREE';
  else type = 'NONE';
  return { status, type };
}

/** A member can renew early, but not years ahead (stops an accidental second payment). */
export const RENEW_WINDOW_DAYS = 30;

export function canRenewNow(user, now = new Date()) {
  if (!user || user.role === 'ADMIN') return false;
  if (!hasActiveMembership(user, now)) return true;
  if (!user.membershipExpiry) return false; // legacy, free year not started
  const daysLeft = (new Date(user.membershipExpiry) - now) / 86_400_000;
  return daysLeft <= RENEW_WINDOW_DAYS;
}
