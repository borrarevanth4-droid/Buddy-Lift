import prisma from '@/lib/db';
import { errorJson, handle, json } from '@/lib/http';
import { confirmWithRazorpay, grantMembership } from '@/lib/payments';
import { isValidWebhookSignature, razorpayKeys } from '@/lib/razorpay';

const MAX_BODY_BYTES = 256 * 1024;
const HANDLED = new Set(['payment.captured', 'payment.authorized', 'order.paid']);

/**
 * Razorpay → BuddyLift: activates the membership when Razorpay reports a payment, even if the member's
 * browser never came back. Only requests signed with RAZORPAY_WEBHOOK_SECRET (HMAC-SHA256 of the exact
 * body) are read; the payment then goes through the same checks as /payments/verify, and an order is
 * counted once however often Razorpay retries. Set up in the dashboard: Settings → Webhooks →
 * https://<site>/api/payments/webhook, events payment.captured and order.paid.
 */
export const POST = handle(async (request) => {
  const secret = process.env.RAZORPAY_WEBHOOK_SECRET;
  if (!secret || !razorpayKeys()) return errorJson(503, 'Webhook not configured.', 'CONFIG_ERROR');

  const length = Number(request.headers.get('content-length') || 0);
  if (length > MAX_BODY_BYTES) return errorJson(413, 'Too large.', 'TOO_LARGE');
  const rawBody = await request.text();
  if (rawBody.length > MAX_BODY_BYTES) return errorJson(413, 'Too large.', 'TOO_LARGE');
  if (!isValidWebhookSignature(rawBody, request.headers.get('x-razorpay-signature'), secret)) {
    return errorJson(400, 'Invalid signature.', 'INVALID_SIGNATURE');
  }

  let event;
  try {
    event = JSON.parse(rawBody);
  } catch {
    return errorJson(400, 'Invalid body.', 'BAD_REQUEST');
  }
  if (!HANDLED.has(event?.event)) return json({ ok: true, ignored: true });

  const rzpPayment = event.payload?.payment?.entity;
  const orderId = rzpPayment?.order_id;
  if (typeof orderId !== 'string') return json({ ok: true, ignored: true });

  const payment = await prisma.payment.findUnique({ where: { razorpayOrderId: orderId } });
  // Not one of ours (another app on the same Razorpay account): acknowledge so Razorpay stops retrying.
  if (!payment) return json({ ok: true, ignored: true });
  if (payment.status === 'PAID' && payment.razorpayPaymentId === rzpPayment.id) return json({ ok: true });

  try {
    const paymentId = await confirmWithRazorpay(payment, rzpPayment);
    if (!paymentId) {
      console.error(`[payments] webhook: payment for order ${orderId} did not match the order (amount, currency or status)`);
      return json({ ok: true, counted: false });
    }
    const granted = await grantMembership(payment, paymentId, rzpPayment);
    return json({ ok: true, counted: Boolean(granted) });
  } catch (err) {
    // Razorpay retries webhooks that fail, so a temporary error here is recovered later.
    console.error('[payments] webhook failed:', err.message);
    return errorJson(500, 'Try again.', 'RETRY');
  }
});
