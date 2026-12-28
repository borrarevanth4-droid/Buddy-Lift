/** Payments as admins see them (Payments section, a member's history, a coupon's uses). */

const isFree = (p) => p.razorpayOrderId.startsWith('order_free_');
const isTest = (p) => p.razorpayOrderId.startsWith('order_mock_');

/** How it was paid, for the badge: UPI / CARD / NETBANKING / WALLET / … / FREE_CODE / TEST. */
export function paymentMode(p) {
  if (p.method) return p.method.toUpperCase();
  if (isFree(p)) return 'FREE_CODE';
  if (isTest(p)) return 'TEST';
  return p.status === 'PAID' ? 'RAZORPAY' : null;
}

/** A payment row for admins. `member` is added when the row includes its user. */
export function toAdminPayment(p) {
  const real = !isFree(p) && !isTest(p);
  return {
    id: p.id,
    status: p.status, // CREATED (started, not finished) / PAID / FAILED
    paidInr: p.amountPaise / 100,
    listInr: (p.listPaise ?? p.amountPaise + (p.discountPaise || 0)) / 100,
    discountInr: (p.discountPaise || 0) / 100,
    code: p.discountCode?.code ?? null,
    mode: paymentMode(p),
    modeDetail: p.methodDetail ?? null,
    razorpayPaymentId: real ? p.razorpayPaymentId : null,
    razorpayOrderId: real ? p.razorpayOrderId : null,
    createdAt: p.createdAt,
    paidAt: p.paidAt,
    ...(p.user ? { member: { id: p.user.id, fullName: p.user.fullName, email: p.user.email, isLegacyMember: p.user.isLegacyMember } } : {}),
  };
}
