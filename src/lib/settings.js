import prisma from '@/lib/db';

const APPROVAL = 'approval_required';
const PAYMENTS = 'payments_enabled';
const EXTRA_EMAILS = 'extra_emails_enabled';

/**
 * Whether new sign-ups wait for an admin to approve them. On unless an admin turned it off (no row,
 * or the table can't be read, means on: the safe default).
 */
export async function approvalRequired() {
  try {
    const row = await prisma.appSetting.findUnique({ where: { key: APPROVAL } });
    return row?.value !== 'false';
  } catch {
    return true;
  }
}

export async function setApprovalRequired(on) {
  const value = on ? 'true' : 'false';
  await prisma.appSetting.upsert({ where: { key: APPROVAL }, create: { key: APPROVAL, value }, update: { value } });
}

// The two switches below are read on almost every request, so each server instance keeps them for
// 30 seconds. Changing one clears this instance's copy at once; other instances follow within 30 s.
const CACHE_MS = 30_000;
const cache = new Map();

async function readSwitch(key, whenUnset, whenUnreadable) {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < CACHE_MS) return hit.on;
  try {
    const row = await prisma.appSetting.findUnique({ where: { key } });
    const on = row ? row.value === 'true' : whenUnset;
    cache.set(key, { on, at: Date.now() });
    return on;
  } catch {
    return whenUnreadable;
  }
}

async function writeSwitch(key, on) {
  const value = on ? 'true' : 'false';
  await prisma.appSetting.upsert({ where: { key }, create: { key, value }, update: { value } });
  cache.set(key, { on, at: Date.now() });
}

/**
 * Whether members pay for a membership. Off until an admin turns it on: every approved member gets
 * in, and members see no membership or payment screens at all. If the table can't be read, payment
 * stays required.
 */
export const paymentsEnabled = () => readSwitch(PAYMENTS, false, true);
export const setPaymentsEnabled = (on) => writeSwitch(PAYMENTS, on);

/**
 * Whether BuddyLift sends the optional emails (welcome, approved, forwarded…). Off until an admin
 * turns it on: only codes and sign-in links are sent (see ESSENTIAL_KINDS in lib/email.js).
 */
export const extraEmailsEnabled = () => readSwitch(EXTRA_EMAILS, false, false);
export const setExtraEmailsEnabled = (on) => writeSwitch(EXTRA_EMAILS, on);
