/** An admin-set membership price for one member (approval, or later from the member's page). */
import { membershipPricePaise } from '@/lib/razorpay';

/** Highest price an admin can set: a typo guard, ten times the standard price. */
const maxPaise = () => membershipPricePaise() * 10;

/**
 * Reads the price an admin typed, in rupees. Returns { paise } (null = the standard price) or { error }.
 * Empty, null or the standard price itself mean "standard". Razorpay can't charge under ₹1: for free,
 * give a free year instead.
 */
export function priceForMember(priceInr) {
  if (priceInr === undefined || priceInr === null || priceInr === '') return { paise: null };
  const inr = Number(priceInr);
  if (!Number.isFinite(inr)) return { error: 'Enter the price as a number of rupees.' };
  const paise = Math.round(inr * 100);
  if (paise < 100) return { error: 'The price must be at least ₹1. To let them in free, choose "Free year" instead.' };
  if (paise > maxPaise()) return { error: `The price can be at most ₹${(maxPaise() / 100).toLocaleString('en-IN')}.` };
  return { paise: paise === membershipPricePaise() ? null : paise };
}
