import { z } from 'zod';
import prisma from '@/lib/db';
import { requireUser } from '@/lib/auth';
import { errorJson, handle, json, parseJson } from '@/lib/http';
import { grantMembership, settlePayment } from '@/lib/payments';
import { isValidPaymentSignature, razorpayKeys } from '@/lib/razorpay';
import { rateLimit } from '@/lib/rate-limit';

const id = z.string().trim().min(1, 'Missing payment details').max(64).regex(/^[A-Za-z0-9_]+$/, 'Invalid payment details');
const schema = z.object({
  razorpay_order_id: id,
  razorpay_payment_id: id.optional(),
  razorpay_signature: z.string().trim().regex(/^[a-f0-9]{64}$/i, 'Invalid payment details').optional(),
});

const failed = () => errorJson(400, 'Payment verification failed.', 'INVALID_SIGNATURE');
const done = (membershipExpiry) => json({ message: 'Payment verified. Your membership is active!', membershipExpiry });

/**
 * Confirms a Razorpay payment from the browser and grants one year of membership, once per order.
 * The order must belong to the caller, the signature must be Razorpay's, and the payment is then
 * looked up with Razorpay: right order, full amount, money captured. (v2 accepted the literal
 * signature "mock_signature" in production, so anyone could get membership for free.)
 */
export const POST = handle(async (request) => {
  const user = await requireUser(request, { allowUnpaid: true });
  await rateLimit(`verify-payment:${user.id}`, 30, 60 * 60);
  const body = await parseJson(request, schema);
  const payment = await prisma.payment.findUnique({ where: { razorpayOrderId: body.razorpay_order_id } });
  if (!payment || payment.userId !== user.id) return failed();
  // Free (100% off) orders are settled when they're created; there's nothing to verify.
  if (payment.razorpayOrderId.startsWith('order_free_')) return failed();

  const keys = razorpayKeys();
  if (payment.razorpayOrderId.startsWith('order_mock_')) {
    // Mock orders exist only in local development without keys; never accepted in production.
    if (keys || process.env.NODE_ENV === 'production') return failed();
    const granted = await grantMembership(payment, body.razorpay_payment_id || `pay_mock_${payment.id.slice(0, 8)}`);
    return granted ? done(granted.membershipExpiry) : failed();
  }

  if (!keys) return errorJson(503, 'Payments are not available right now.', 'CONFIG_ERROR');
  const paymentId = body.razorpay_payment_id;
  if (!paymentId || !body.razorpay_signature) return failed();
  if (!isValidPaymentSignature(payment.razorpayOrderId, paymentId, body.razorpay_signature, keys.keySecret)) return failed();

  let granted;
  try {
    granted = await settlePayment(payment, paymentId);
  } catch (err) {
    console.error('[payments] verify: Razorpay lookup failed:', err.message);
    return errorJson(502, "We couldn't confirm your payment with Razorpay yet. If money was taken, your membership will be activated automatically. Check again in a minute.", 'PAYMENT_PENDING');
  }
  return granted ? done(granted.membershipExpiry) : failed();
});
