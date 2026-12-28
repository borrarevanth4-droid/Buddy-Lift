import prisma from '@/lib/db';
import { requireUser } from '@/lib/auth';
import { paymentsEnabled } from '@/lib/settings';
import { errorJson, handle, json } from '@/lib/http';
import { canRenewNow, hasActiveMembership, RENEW_WINDOW_DAYS } from '@/lib/membership';
import { confirmWithRazorpay, grantMembership, memberListPaise } from '@/lib/payments';
import { fetchOrderPayments, membershipPricePaise, razorpayKeys } from '@/lib/razorpay';
import { withinRateLimit } from '@/lib/rate-limit';

/** Unpaid orders this recent are checked with Razorpay for a payment the browser never reported. */
const RECOVER_WITHIN_MS = 3 * 24 * 60 * 60 * 1000;

/**
 * The membership page's data: price, current status, whether renewing is open. With ?check=1 it also
 * asks Razorpay about the member's recent unpaid orders, so money taken while the tab was closed
 * (or the connection dropped) still activates the membership. The webhook does the same on its own.
 */
export const GET = handle(async (request) => {
  // Payments switched off: members must not learn there is a payment at all.
  if (!(await paymentsEnabled())) return errorJson(404, 'Not found.', 'NOT_FOUND');
  let user = await requireUser(request, { allowUnpaid: true });
  const keys = razorpayKeys();
  let recovered = false;

  const wantsCheck = new URL(request.url).searchParams.get('check') === '1';
  if (wantsCheck && keys && user.role !== 'ADMIN' && (await withinRateLimit(`payment-status:${user.id}`, 20, 60 * 60))) {
    const pending = await prisma.payment.findMany({
      where: { userId: user.id, status: 'CREATED', createdAt: { gte: new Date(Date.now() - RECOVER_WITHIN_MS) }, NOT: [{ razorpayOrderId: { startsWith: 'order_mock_' } }, { razorpayOrderId: { startsWith: 'order_free_' } }] },
      orderBy: { createdAt: 'desc' },
      take: 3,
    });
    for (const payment of pending) {
      try {
        for (const attempt of await fetchOrderPayments(payment.razorpayOrderId)) {
          if (attempt.status !== 'captured' && attempt.status !== 'authorized') continue;
          const paymentId = await confirmWithRazorpay(payment, attempt);
          if (paymentId && (await grantMembership(payment, paymentId, attempt))) { recovered = true; break; }
        }
      } catch (err) {
        console.error('[payments] status check failed:', err.message);
      }
    }
    if (recovered) user = await prisma.user.findUnique({ where: { id: user.id } });
  }

  return json({
    active: hasActiveMembership(user),
    membershipExpiry: user.membershipExpiry,
    isLegacyMember: user.isLegacyMember,
    canRenew: canRenewNow(user),
    renewWindowDays: RENEW_WINDOW_DAYS,
    // This member's price (an admin may have set one for them), and the standard one to show the saving.
    priceInr: memberListPaise(user) / 100,
    standardPriceInr: membershipPricePaise() / 100,
    // Razorpay test keys: checkout takes only test cards/UPI and no money moves. The page says so.
    testMode: Boolean(razorpayKeys()?.keyId.startsWith('rzp_test_')),
    available: Boolean(keys) || process.env.NODE_ENV !== 'production',
    recovered,
  });
});
