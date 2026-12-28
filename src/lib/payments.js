/**
 * Turning a Razorpay payment into a membership year. Used by /payments/verify (the browser),
 * /payments/status (recovery after a closed tab) and /payments/webhook (Razorpay itself), so all three
 * apply the same checks, and a payment is counted once however many of them report it.
 */
import prisma from '@/lib/db';
import { addYears } from '@/lib/login';
import { capturePayment, fetchPayment, membershipPricePaise } from '@/lib/razorpay';
import { logUser } from '@/lib/userLog';

/** This member's price before any coupon: the one an admin set for them, else the standard price. */
export const memberListPaise = (user) => user?.membershipPricePaise ?? membershipPricePaise();

/**
 * How the member paid, from Razorpay's payment: the method, and the bank / wallet / card network.
 * Card numbers and UPI IDs are personal and never kept.
 */
export function paymentMethodOf(rzpPayment) {
  const method = typeof rzpPayment?.method === 'string' ? rzpPayment.method.slice(0, 20) : null;
  if (!method) return {};
  let detail = null;
  if (method === 'netbanking') detail = rzpPayment.bank;
  else if (method === 'wallet') detail = rzpPayment.wallet;
  else if (method === 'card' || method === 'emi') detail = [rzpPayment.card?.network, rzpPayment.card?.type].filter(Boolean).join(' ');
  return { method, methodDetail: typeof detail === 'string' && detail ? detail.slice(0, 60) : null };
}

/**
 * Checks a payment as Razorpay reports it against the order we created: same order, same amount and
 * currency, and money actually captured. An authorized-but-uncaptured payment is captured here.
 * Returns the payment id when it can be counted, otherwise null.
 */
export async function confirmWithRazorpay(payment, rzpPayment) {
  if (!rzpPayment || rzpPayment.order_id !== payment.razorpayOrderId) return null;
  if (rzpPayment.amount !== payment.amountPaise || rzpPayment.currency !== payment.currency) return null;
  let status = rzpPayment.status;
  if (status === 'authorized') {
    const captured = await capturePayment(rzpPayment.id, payment.amountPaise, payment.currency);
    status = captured?.status;
  }
  return status === 'captured' ? rzpPayment.id : null;
}

class CodeUsedUp extends Error {}

/**
 * Marks the order paid and extends the member's membership by a year, once per order. Renewing early
 * extends from the current expiry instead of losing the remaining days.
 * Returns { membershipExpiry } on success (also when this payment was already counted), otherwise null.
 */
export async function grantMembership(payment, paymentId, rzpPayment = null) {
  let result;
  try {
    result = await prisma.$transaction(async (tx) => {
      const { count } = await tx.payment.updateMany({
        where: { id: payment.id, status: 'CREATED' },
        data: { status: 'PAID', razorpayPaymentId: paymentId, paidAt: new Date(), ...paymentMethodOf(rzpPayment) },
      });
      if (count !== 1) return null;
      // The code's use is counted when the payment is counted, in the same transaction. A free (100% off)
      // use must also fit under maxUses right now; a paid one is counted even if the code filled up
      // meanwhile, because the member's money has already been taken.
      if (payment.discountCodeId) {
        const limit = payment.amountPaise === 0
          ? { OR: [{ maxUses: null }, { usedCount: { lt: prisma.discountCode.fields.maxUses } }] }
          : {};
        const used = await tx.discountCode.updateMany({ where: { id: payment.discountCodeId, ...limit }, data: { usedCount: { increment: 1 } } });
        if (used.count !== 1 && payment.amountPaise === 0) throw new CodeUsedUp();
      }
      const current = await tx.user.findUnique({ where: { id: payment.userId }, select: { membershipExpiry: true } });
      const now = new Date();
      const from = current.membershipExpiry && current.membershipExpiry > now ? current.membershipExpiry : now;
      const membershipExpiry = addYears(from, 1);
      await tx.user.update({ where: { id: payment.userId }, data: { isEliteMember: true, membershipExpiry } });
      return { membershipExpiry };
    });
    if (result) {
      const rupees = (payment.amountPaise / 100).toLocaleString('en-IN');
      await logUser(payment.userId, 'PAID', { device: false, detail: payment.amountPaise === 0 ? 'Free with a coupon' : `₹${rupees}${rzpPayment?.method ? ` by ${rzpPayment.method}` : ''}` });
    }
  } catch (err) {
    if (err instanceof CodeUsedUp) return null;
    // The database allows one paid use of a code per member (payments_one_paid_use_per_code).
    if (err?.code === 'P2002') {
      if (payment.amountPaise > 0) console.error(`[payments] order ${payment.razorpayOrderId}: member already used this code; refund payment ${paymentId} in the Razorpay dashboard`);
      return null;
    }
    throw err;
  }
  if (result) return result;

  // Not updated: already counted (browser retry, or the webhook got there first) or a different payment.
  const fresh = await prisma.payment.findUnique({ where: { id: payment.id }, include: { user: { select: { membershipExpiry: true } } } });
  if (fresh?.status === 'PAID' && fresh.razorpayPaymentId === paymentId) return { membershipExpiry: fresh.user.membershipExpiry };
  if (fresh?.status === 'PAID') {
    // A second successful payment on an order that was already paid: money taken twice. Flag it for a refund.
    console.error(`[payments] order ${payment.razorpayOrderId} received a second payment ${paymentId}; refund it in the Razorpay dashboard`);
  }
  return null;
}

/** Looks the payment up with Razorpay, checks it, and grants the membership. */
export async function settlePayment(payment, paymentId) {
  const rzpPayment = await fetchPayment(paymentId);
  const confirmedId = await confirmWithRazorpay(payment, rzpPayment);
  return confirmedId ? grantMembership(payment, confirmedId, rzpPayment) : null;
}
