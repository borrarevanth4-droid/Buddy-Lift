import { createHmac } from 'crypto';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { canRenewNow, hasActiveMembership } from '@/lib/membership';
import { isValidPaymentSignature, isValidWebhookSignature, razorpayKeys } from '@/lib/razorpay';
import { confirmWithRazorpay } from '@/lib/payments';

const now = new Date('2027-01-15T00:00:00Z');
const days = (n) => new Date(now.getTime() + n * 86_400_000);

describe('who has an active membership', () => {
  it('admins always; members only until their expiry', () => {
    expect(hasActiveMembership({ role: 'ADMIN' }, now)).toBe(true);
    expect(hasActiveMembership({ role: 'USER', membershipExpiry: days(10) }, now)).toBe(true);
    expect(hasActiveMembership({ role: 'USER', membershipExpiry: days(-1) }, now)).toBe(false);
    expect(hasActiveMembership({ role: 'USER', membershipExpiry: null }, now)).toBe(false);
    // Paid once long ago: the Elite flag alone doesn't count, only the date.
    expect(hasActiveMembership({ role: 'USER', isEliteMember: true, membershipExpiry: days(-30) }, now)).toBe(false);
    // Legacy member whose free year starts at first login.
    expect(hasActiveMembership({ role: 'LEGACY', isLegacyMember: true, membershipExpiry: null }, now)).toBe(true);
  });

  it('opens renewal only in the last 30 days or after expiry', () => {
    expect(canRenewNow({ role: 'USER', membershipExpiry: null }, now)).toBe(true);
    expect(canRenewNow({ role: 'USER', membershipExpiry: days(200) }, now)).toBe(false);
    expect(canRenewNow({ role: 'USER', membershipExpiry: days(20) }, now)).toBe(true);
    expect(canRenewNow({ role: 'USER', membershipExpiry: days(-5) }, now)).toBe(true);
    expect(canRenewNow({ role: 'ADMIN' }, now)).toBe(false);
  });
});

describe('Razorpay signatures', () => {
  const secret = 'test_secret_value';

  it('accepts only the checkout signature for this exact order and payment', () => {
    const sig = createHmac('sha256', secret).update('order_A|pay_B').digest('hex');
    expect(isValidPaymentSignature('order_A', 'pay_B', sig, secret)).toBe(true);
    expect(isValidPaymentSignature('order_A', 'pay_C', sig, secret)).toBe(false);
    expect(isValidPaymentSignature('order_A', 'pay_B', sig, 'other_secret')).toBe(false);
    expect(isValidPaymentSignature('order_A', 'pay_B', 'mock_signature', secret)).toBe(false);
    expect(isValidPaymentSignature('order_A', 'pay_B', undefined, secret)).toBe(false);
  });

  it('accepts a webhook only when the exact body is signed with the webhook secret', () => {
    const body = JSON.stringify({ event: 'payment.captured' });
    const sig = createHmac('sha256', secret).update(body).digest('hex');
    expect(isValidWebhookSignature(body, sig, secret)).toBe(true);
    expect(isValidWebhookSignature(`${body} `, sig, secret)).toBe(false);
    expect(isValidWebhookSignature(body, sig, '')).toBe(false);
    expect(isValidWebhookSignature(body, null, secret)).toBe(false);
  });
});

describe('checking a payment with Razorpay', () => {
  const order = { razorpayOrderId: 'order_A', amountPaise: 350000, currency: 'INR' };
  const paid = { id: 'pay_B', order_id: 'order_A', amount: 350000, currency: 'INR', status: 'captured' };

  it('counts a captured payment of the full amount for this order', async () => {
    expect(await confirmWithRazorpay(order, paid)).toBe('pay_B');
  });

  it('refuses another order, a smaller amount, another currency, or money not taken', async () => {
    expect(await confirmWithRazorpay(order, { ...paid, order_id: 'order_Z' })).toBeNull();
    expect(await confirmWithRazorpay(order, { ...paid, amount: 100 })).toBeNull();
    expect(await confirmWithRazorpay(order, { ...paid, currency: 'USD' })).toBeNull();
    expect(await confirmWithRazorpay(order, { ...paid, status: 'failed' })).toBeNull();
    expect(await confirmWithRazorpay(order, { ...paid, status: 'refunded' })).toBeNull();
    expect(await confirmWithRazorpay(order, null)).toBeNull();
  });
});

describe('Razorpay keys on the live site', () => {
  afterEach(() => vi.unstubAllEnvs());

  it('refuses test-mode keys in production unless explicitly allowed', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('RAZORPAY_KEY_ID', 'rzp_test_abc');
    vi.stubEnv('RAZORPAY_KEY_SECRET', 'secret');
    vi.stubEnv('RAZORPAY_ALLOW_TEST_MODE', '');
    expect(razorpayKeys()).toBeNull();
    vi.stubEnv('RAZORPAY_ALLOW_TEST_MODE', 'true');
    expect(razorpayKeys()).toEqual({ keyId: 'rzp_test_abc', keySecret: 'secret' });
    vi.stubEnv('RAZORPAY_KEY_ID', 'rzp_live_abc');
    vi.stubEnv('RAZORPAY_ALLOW_TEST_MODE', '');
    expect(razorpayKeys()).toEqual({ keyId: 'rzp_live_abc', keySecret: 'secret' });
  });
});

describe('discount codes', async () => {
  const { codeProblem, discountPaiseFor, finalPaiseFor, normalizeCode, CODE_PATTERN } = await import('@/lib/discounts');
  const { membershipSummary } = await import('@/lib/membership');
  const list = 350000;
  const base = { isActive: true, expiresAt: null, maxUses: null, usedCount: 0, allowedEmails: [] };

  it('works out percent and fixed discounts on the server price', () => {
    expect(discountPaiseFor({ type: 'PERCENT', value: 20 }, list)).toBe(70000);
    expect(discountPaiseFor({ type: 'FIXED', value: 500 }, list)).toBe(50000);
    expect(discountPaiseFor({ type: 'FIXED', value: 9999 }, list)).toBe(list); // never more than the price
    expect(finalPaiseFor(list, 70000)).toBe(280000);
    expect(finalPaiseFor(list, list)).toBe(0);
    expect(finalPaiseFor(list, list - 50)).toBe(0); // under ₹1 can't be charged: free
  });

  it('applies every limit: paused, expired, used up, other emails', () => {
    const now = new Date('2027-01-15T00:00:00Z');
    expect(codeProblem(base, 'a@x.com', now)).toBeNull();
    expect(codeProblem(null, 'a@x.com', now)).toMatch(/isn't valid/);
    expect(codeProblem({ ...base, isActive: false }, 'a@x.com', now)).toMatch(/not active/);
    expect(codeProblem({ ...base, expiresAt: new Date('2027-01-14') }, 'a@x.com', now)).toMatch(/expired/);
    expect(codeProblem({ ...base, maxUses: 2, usedCount: 2 }, 'a@x.com', now)).toMatch(/fully used/);
    expect(codeProblem({ ...base, maxUses: 2, usedCount: 1 }, 'a@x.com', now)).toBeNull();
    // Someone else's personal code looks exactly like a code that doesn't exist.
    expect(codeProblem({ ...base, allowedEmails: ['b@x.com'] }, 'a@x.com', now)).toBe(codeProblem(null, 'a@x.com', now));
    expect(codeProblem({ ...base, allowedEmails: ['b@x.com'] }, 'B@X.com', now)).toBeNull();
  });

  it('accepts only plain code text', () => {
    expect(normalizeCode(' launch20 ')).toBe('LAUNCH20');
    expect(CODE_PATTERN.test('LAUNCH20')).toBe(true);
    expect(CODE_PATTERN.test("X' OR 1=1")).toBe(false);
    expect(CODE_PATTERN.test('AB')).toBe(false);
  });

  it('tells admins what kind of membership each member has', () => {
    const now = new Date('2027-01-15T00:00:00Z');
    const later = new Date('2027-06-01');
    expect(membershipSummary({ isLegacyMember: true, membershipExpiry: null }, undefined, now)).toEqual({ status: 'NOT_STARTED', type: 'LEGACY' });
    expect(membershipSummary({ membershipExpiry: null }, undefined, now)).toEqual({ status: 'UNPAID', type: 'NONE' });
    expect(membershipSummary({ membershipExpiry: later }, { paidCount: 1, chargedPaise: 280000 }, now)).toEqual({ status: 'ACTIVE', type: 'PAID' });
    expect(membershipSummary({ membershipExpiry: later }, { paidCount: 1, chargedPaise: 0 }, now).type).toBe('FREE_CODE');
    expect(membershipSummary({ membershipExpiry: later }, { paidCount: 0, chargedPaise: 0 }, now).type).toBe('ADMIN_FREE');
    expect(membershipSummary({ membershipExpiry: new Date('2027-01-25') }, undefined, now).status).toBe('EXPIRING');
    expect(membershipSummary({ isLegacyMember: true, membershipExpiry: new Date('2027-01-01') }, undefined, now)).toEqual({ status: 'EXPIRED', type: 'LEGACY' });
  });
});

describe('price an admin sets for one member', async () => {
  const { priceForMember } = await import('@/lib/memberPrice');
  const { memberListPaise, paymentMethodOf } = await import('@/lib/payments');
  const { toAdminPayment } = await import('@/lib/adminPayments');

  it('reads rupees, treats empty or the standard price as standard, and refuses nonsense', () => {
    vi.stubEnv('MEMBERSHIP_PRICE_INR', '3500');
    expect(priceForMember(null)).toEqual({ paise: null });
    expect(priceForMember('')).toEqual({ paise: null });
    expect(priceForMember(3500)).toEqual({ paise: null });
    expect(priceForMember('2000')).toEqual({ paise: 200000 });
    expect(priceForMember(0).error).toMatch(/at least ₹1/);
    expect(priceForMember('abc').error).toMatch(/number/);
    expect(priceForMember(1_000_000).error).toMatch(/at most/);
    vi.unstubAllEnvs();
  });

  it('charges the member their own price when one is set', () => {
    expect(memberListPaise({ membershipPricePaise: 200000 })).toBe(200000);
    expect(memberListPaise({ membershipPricePaise: null })).toBe(memberListPaise({}));
  });

  it('keeps how they paid, never the card number or UPI ID', () => {
    expect(paymentMethodOf({ method: 'upi', vpa: 'someone@okbank' })).toEqual({ method: 'upi', methodDetail: null });
    expect(paymentMethodOf({ method: 'netbanking', bank: 'HDFC' })).toEqual({ method: 'netbanking', methodDetail: 'HDFC' });
    expect(paymentMethodOf({ method: 'card', card: { network: 'Visa', type: 'credit', last4: '1111' } })).toEqual({ method: 'card', methodDetail: 'Visa credit' });
    expect(paymentMethodOf(null)).toEqual({});
  });

  it('shows admins the mode, and hides fake Razorpay ids of free and test orders', () => {
    const base = { id: 'p', status: 'PAID', amountPaise: 0, discountPaise: 350000, listPaise: 350000, createdAt: new Date(), paidAt: new Date() };
    expect(toAdminPayment({ ...base, razorpayOrderId: 'order_free_x', razorpayPaymentId: 'pay_free_x', method: 'FREE_CODE' })).toMatchObject({ mode: 'FREE_CODE', razorpayPaymentId: null, listInr: 3500 });
    expect(toAdminPayment({ ...base, amountPaise: 350000, discountPaise: 0, razorpayOrderId: 'order_A', razorpayPaymentId: 'pay_B', method: 'upi' })).toMatchObject({ mode: 'UPI', razorpayPaymentId: 'pay_B', paidInr: 3500 });
  });
});
