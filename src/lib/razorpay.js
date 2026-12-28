/**
 * Razorpay over its REST API (no SDK, which pulled in a vulnerable axios). The price is set on the
 * server; the browser's amount is never used, and a payment only counts after the server has checked
 * it with Razorpay itself (see lib/payments.js).
 */
import { createHmac, timingSafeEqual } from 'crypto';

/**
 * The API keys, or null when payments aren't set up. On the live site, test-mode keys (rzp_test_…)
 * are refused unless RAZORPAY_ALLOW_TEST_MODE=true: a test card would otherwise buy a real membership.
 */
export function razorpayKeys() {
  const keyId = process.env.RAZORPAY_KEY_ID;
  const keySecret = process.env.RAZORPAY_KEY_SECRET;
  if (!keyId || !keySecret || keyId.includes('xxxx')) return null;
  if (process.env.NODE_ENV === 'production' && keyId.startsWith('rzp_test_') && process.env.RAZORPAY_ALLOW_TEST_MODE !== 'true') {
    console.error('[payments] test-mode Razorpay keys are not accepted in production (set RAZORPAY_ALLOW_TEST_MODE=true to allow)');
    return null;
  }
  return { keyId, keySecret };
}

/** Elite membership price in paise, from MEMBERSHIP_PRICE_INR (default ₹3,500, as the page shows). */
export function membershipPricePaise() {
  const rupees = Number(process.env.MEMBERSHIP_PRICE_INR || '3500');
  if (!Number.isInteger(rupees) || rupees <= 0) throw new Error('MEMBERSHIP_PRICE_INR must be a positive whole number');
  return rupees * 100;
}

async function razorpayApi(method, path, body) {
  const keys = razorpayKeys();
  if (!keys) throw new Error('Razorpay is not configured');
  const base = process.env.RAZORPAY_API_BASE || 'https://api.razorpay.com';
  const res = await fetch(`${base}/v1${path}`, {
    method,
    headers: {
      ...(body ? { 'Content-Type': 'application/json' } : {}),
      Authorization: `Basic ${Buffer.from(`${keys.keyId}:${keys.keySecret}`).toString('base64')}`,
    },
    body: body ? JSON.stringify(body) : undefined,
    cache: 'no-store',
    signal: AbortSignal.timeout(15_000),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data?.error?.description || `Razorpay responded ${res.status}`);
  return data;
}

export function createOrder(amountPaise, receipt, notes) {
  return razorpayApi('POST', '/orders', { amount: amountPaise, currency: 'INR', receipt, notes });
}

/** The payment as Razorpay recorded it (status, amount, order); never trust the browser's copy. */
export function fetchPayment(paymentId) {
  return razorpayApi('GET', `/payments/${encodeURIComponent(paymentId)}`);
}

/** Every payment attempt made against an order (to recover a payment whose browser closed). */
export async function fetchOrderPayments(orderId) {
  const data = await razorpayApi('GET', `/orders/${encodeURIComponent(orderId)}/payments`);
  return Array.isArray(data?.items) ? data.items : [];
}

/** Captures an authorized payment (only needed if automatic capture is off in the dashboard). */
export function capturePayment(paymentId, amountPaise, currency) {
  return razorpayApi('POST', `/payments/${encodeURIComponent(paymentId)}/capture`, { amount: amountPaise, currency });
}

function safeEqualHex(expectedHex, actual) {
  const expected = Buffer.from(expectedHex);
  const given = Buffer.from(String(actual ?? ''));
  return expected.length === given.length && timingSafeEqual(expected, given);
}

/** Razorpay Checkout signature: HMAC-SHA256("<order_id>|<payment_id>", key secret), hex. */
export function isValidPaymentSignature(orderId, paymentId, signature, keySecret) {
  return safeEqualHex(createHmac('sha256', keySecret).update(`${orderId}|${paymentId}`).digest('hex'), signature);
}

/** Webhook signature: HMAC-SHA256 of the exact request body with the webhook secret, hex. */
export function isValidWebhookSignature(rawBody, signature, webhookSecret) {
  if (!webhookSecret || !signature) return false;
  return safeEqualHex(createHmac('sha256', webhookSecret).update(rawBody).digest('hex'), signature);
}
