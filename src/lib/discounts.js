/**
 * Discount codes for the membership payment. The price is always worked out here, on the server,
 * from the code's row in the database; the browser only sends the code text.
 */
import prisma from '@/lib/db';

export const CODE_PATTERN = /^[A-Z0-9][A-Z0-9_-]{2,29}$/;
/** Razorpay can't charge less than ₹1: a discount that leaves less than that makes the membership free. */
const MIN_CHARGE_PAISE = 100;

export const normalizeCode = (code) => String(code ?? '').trim().toUpperCase();

/** Paise taken off `listPaise` by this code (never more than the list price). */
export function discountPaiseFor(code, listPaise) {
  const off = code.type === 'PERCENT' ? Math.round((listPaise * code.value) / 100) : code.value * 100;
  return Math.min(listPaise, Math.max(0, off));
}

/** What the member pays: the list price minus the discount; anything under ₹1 becomes free. */
export function finalPaiseFor(listPaise, discountPaise) {
  const left = listPaise - discountPaise;
  return left < MIN_CHARGE_PAISE ? 0 : left;
}

/**
 * Checks a code row against a member, without touching the database. Returns null when the code can
 * be used, otherwise the message to show. Unknown codes and codes meant for someone else get the
 * same answer, so codes and their email lists can't be probed.
 */
export function codeProblem(code, email, now = new Date()) {
  if (!code) return 'This code isn\'t valid.';
  const emails = code.allowedEmails || [];
  if (emails.length && !emails.includes(String(email).toLowerCase())) return 'This code isn\'t valid.';
  if (!code.isActive) return 'This code is not active right now.';
  if (code.expiresAt && new Date(code.expiresAt) <= now) return 'This code has expired.';
  if (code.maxUses != null && code.usedCount >= code.maxUses) return 'This code has been fully used.';
  return null;
}

/**
 * Looks a code up for this member and prices the membership with it.
 * Returns { code, listPaise, discountPaise, amountPaise } or { error }.
 */
export async function priceWithCode(rawCode, user, listPaise) {
  const text = normalizeCode(rawCode);
  if (!CODE_PATTERN.test(text)) return { error: 'This code isn\'t valid.' };
  const code = await prisma.discountCode.findUnique({ where: { code: text } });
  const problem = codeProblem(code, user.email);
  if (problem) return { error: problem };
  const usedBefore = await prisma.payment.count({ where: { userId: user.id, discountCodeId: code.id, status: 'PAID' } });
  if (usedBefore) return { error: 'You have already used this code.' };
  const discountPaise = discountPaiseFor(code, listPaise);
  return { code, listPaise, discountPaise, amountPaise: finalPaiseFor(listPaise, discountPaise) };
}

/** A code as admins see it. */
export function toAdminCode(code) {
  return {
    id: code.id,
    code: code.code,
    type: code.type,
    value: code.value,
    maxUses: code.maxUses,
    usedCount: code.usedCount,
    expiresAt: code.expiresAt,
    allowedEmails: code.allowedEmails,
    isActive: code.isActive,
    note: code.note,
    createdAt: code.createdAt,
  };
}
