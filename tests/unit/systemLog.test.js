import { beforeEach, describe, expect, it, vi } from 'vitest';

// Email log (sent / failed / not sent and why) and error log: what is stored, and that the
// "forgot password" answer stays the same while the log says why no code went out.
const state = { user: null, emailLogs: [], errorLogs: [], sent: [] };
vi.mock('@/lib/db', () => ({
  default: {
    user: { findUnique: vi.fn(async () => state.user) },
    emailLog: { create: vi.fn(async ({ data }) => { state.emailLogs.push(data); }), deleteMany: vi.fn(async () => ({})) },
    errorLog: { create: vi.fn(async ({ data }) => { state.errorLogs.push(data); }), deleteMany: vi.fn(async () => ({})) },
  },
}));
vi.mock('@/lib/rate-limit', () => ({ rateLimit: vi.fn(async () => {}), withinRateLimit: vi.fn(async () => true) }));
vi.mock('@/lib/otp', () => ({ hasValidOtp: vi.fn(async () => false), issueOtp: vi.fn(async () => '123456') }));
vi.mock('@/lib/userLog', () => ({ logUser: vi.fn(async () => {}) }));
vi.mock('@/lib/email', () => ({ sendPasswordResetEmail: vi.fn(async (to) => { state.sent.push(to); }) }));

const { maskEmail, scrubEmails, recordError } = await import('@/lib/systemLog');
const { POST: forgot } = await import('@/app/api/auth/forgot-password/route.js');
const ask = () => forgot(new Request('http://localhost/api/auth/forgot-password', {
  method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: 'Member@Example.com' }),
}));

describe('system log helpers', () => {
  it('masks addresses and scrubs them from text', () => {
    expect(maskEmail('jane.doe.1234@gmail.com')).toBe('ja***********@gmail.com');
    expect(maskEmail('a@b.co')).toBe('a*@b.co');
    expect(scrubEmails('Brevo 400: hr.team@acme.co.in is invalid')).toBe('Brevo 400: [email] is invalid');
  });

  it('records a server error without the query string or addresses', async () => {
    state.errorLogs = [];
    await recordError(new Request('http://localhost/api/jobs?email=x@y.com&code=1', { method: 'POST' }), new Error('boom for x@y.com'));
    expect(state.errorLogs).toEqual([{ method: 'POST', path: '/api/jobs', message: 'Error: boom for [email]' }]);
  });
});

describe('forgot password: same answer, logged reason', () => {
  beforeEach(() => { state.emailLogs = []; state.sent = []; });
  const base = { id: 'u1', isVerified: true, isBlocked: false, deletedAt: null };

  it('sends to an approved member', async () => {
    state.user = base;
    const res = await ask();
    expect(res.status).toBe(200);
    expect(state.sent).toEqual(['member@example.com']);
    expect(state.emailLogs).toEqual([]);
  });

  for (const [name, user, reason] of [
    ['removed', { ...base, deletedAt: new Date() }, 'Account was removed by an admin'],
    ['blocked', { ...base, isBlocked: true }, 'Account is blocked'],
    ['pending', { ...base, isVerified: false }, 'Account is not approved yet'],
    ['unknown', null, 'No account with this email'],
  ]) {
    it(`logs why nothing was sent: ${name}`, async () => {
      state.user = user;
      const body = await (await ask()).json();
      expect(body.message).toMatch(/If this email has an approved account/);
      expect(state.sent).toEqual([]);
      expect(state.emailLogs).toEqual([{ userId: user?.id ?? null, kind: 'Password reset code', status: 'NOT_SENT', reason, toMasked: 'me****@example.com' }]);
    });
  }
});
