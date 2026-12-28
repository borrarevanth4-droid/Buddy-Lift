import { z } from 'zod';
import prisma from '@/lib/db';
import { requireUser } from '@/lib/auth';
import { paymentsEnabled } from '@/lib/settings';
import { priceWithCode } from '@/lib/discounts';
import { errorJson, handle, json, parseJson } from '@/lib/http';
import { canRenewNow, RENEW_WINDOW_DAYS } from '@/lib/membership';
import { grantMembership, memberListPaise } from '@/lib/payments';
import { createOrder, razorpayKeys } from '@/lib/razorpay';
import { rateLimit } from '@/lib/rate-limit';

/** An unpaid order this recent is handed out again instead of creating another (double-clicks, two tabs). */
const REUSE_ORDER_MS = 20 * 60 * 1000;

const schema = z.object({ code: z.string().trim().max(40).optional().nullable() }).passthrough();

/**
 * Creates a Razorpay order for a year of membership. The amount comes from MEMBERSHIP_PRICE_INR and the
 * discount code's row, both on the server; any amount the browser sends is ignored (v2 charged the
 * client-supplied amount). A code that makes it free activates the membership at once, without Razorpay.
 * In local development without Razorpay keys, a mock order is returned instead.
 */
export const POST = handle(async (request) => {
  // Payments switched off: members must not learn there is a payment at all.
  if (!(await paymentsEnabled())) return errorJson(404, 'Not found.', 'NOT_FOUND');
  const user = await requireUser(request, { allowUnpaid: true });
  if (user.role === 'ADMIN') return errorJson(400, 'Admin accounts don\'t need a membership.', 'NOT_NEEDED');
  if (!canRenewNow(user)) {
    return errorJson(409, `Your membership is already active. You can renew in the last ${RENEW_WINDOW_DAYS} days before it ends.`, 'ALREADY_ACTIVE');
  }
  await rateLimit(`create-order:${user.id}`, 20, 60 * 60);
  const body = await parseJson(request, schema);

  // The member's own price if an admin set one at approval, else the standard price; coupons apply on top.
  const listPaise = memberListPaise(user);
  let price = { code: null, listPaise, discountPaise: 0, amountPaise: listPaise };
  if (body.code) {
    price = await priceWithCode(body.code, user, listPaise);
    if (price.error) return errorJson(400, price.error, 'INVALID_CODE');
  }
  const discountCodeId = price.code?.id ?? null;
  const record = { userId: user.id, amountPaise: price.amountPaise, listPaise, discountCodeId, discountPaise: price.discountPaise };

  // Free with this code: no Razorpay, the membership starts now.
  if (price.amountPaise === 0) {
    const ref = crypto.randomUUID().replace(/-/g, '').slice(0, 14);
    const payment = await prisma.payment.create({ data: { ...record, razorpayOrderId: `order_free_${ref}`, method: 'FREE_CODE' } });
    const granted = await grantMembership(payment, `pay_free_${ref}`);
    if (!granted) return errorJson(409, 'This code could not be applied. Please try again.', 'INVALID_CODE');
    return json({ free: true, message: 'Your membership is active!', membershipExpiry: granted.membershipExpiry });
  }

  const keys = razorpayKeys();
  const isMock = !keys;
  if (isMock && process.env.NODE_ENV === 'production') return errorJson(503, 'Payments are not available right now.', 'CONFIG_ERROR');

  const recent = await prisma.payment.findFirst({
    where: { userId: user.id, status: 'CREATED', amountPaise: price.amountPaise, discountCodeId, createdAt: { gte: new Date(Date.now() - REUSE_ORDER_MS) } },
    orderBy: { createdAt: 'desc' },
  });
  const reusable = recent && recent.razorpayOrderId.startsWith('order_mock_') === isMock && !recent.razorpayOrderId.startsWith('order_free_') ? recent : null;
  const reply = (orderId, currency) => json({
    id: orderId, orderId, amount: price.amountPaise, listAmount: listPaise, discount: price.discountPaise, currency,
    keyId: isMock ? null : keys.keyId, ...(isMock ? { mock: true } : {}),
  });
  if (reusable) return reply(reusable.razorpayOrderId, reusable.currency);

  if (isMock) {
    const id = `order_mock_${crypto.randomUUID().replace(/-/g, '').slice(0, 14)}`;
    await prisma.payment.create({ data: { ...record, razorpayOrderId: id, method: 'TEST' } });
    return reply(id, 'INR');
  }

  try {
    const notes = { userId: user.id, planType: 'membership_1y', ...(price.code ? { discountCode: price.code.code } : {}) };
    const order = await createOrder(price.amountPaise, `bl_${Date.now()}`, notes);
    if (order.amount !== price.amountPaise || order.currency !== 'INR') throw new Error('Razorpay returned a different amount');
    await prisma.payment.create({ data: { ...record, razorpayOrderId: order.id, currency: order.currency } });
    return reply(order.id, order.currency);
  } catch (err) {
    console.error('[payments] create-order failed:', err.message);
    return errorJson(502, 'Could not start the payment. Please try again.', 'PAYMENT_ERROR');
  }
});
