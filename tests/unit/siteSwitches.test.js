import { beforeEach, describe, expect, it, vi } from 'vitest';

// Admin switches "Payments" and "Extra emails": both off until an admin turns them on. Payments off
// hides every membership detail from members; extra emails off sends only codes and sign-in links.
const state = { rows: {}, failRead: false, emailLog: [] };
vi.mock('@/lib/db', () => ({
  default: {
    appSetting: {
      findUnique: vi.fn(async ({ where }) => { if (state.failRead) throw new Error('db down'); return state.rows[where.key] ?? null; }),
      upsert: vi.fn(async ({ create }) => { state.rows[create.key] = create; }),
    },
  },
}));
vi.mock('@/lib/systemLog', () => ({ recordEmail: vi.fn(async (to, kind, status) => { state.emailLog.push({ kind, status }); }) }));

const settings = await import('@/lib/settings');
const { toOwnProfile, toSessionUser } = await import('@/lib/mappers');
const email = await import('@/lib/email');

const paid = { id: 'u1', role: 'USER', membershipExpiry: new Date(Date.now() + 86_400_000 * 100), isLegacyMember: false };
const unpaid = { id: 'u2', role: 'USER', membershipExpiry: null, isLegacyMember: false };

describe('payments switch', () => {
  beforeEach(() => { state.rows = {}; state.failRead = false; });

  // Each read is moved past the 30-second cache so it really asks the database.
  let clock = Date.now();
  const later = () => { clock += 60_000; vi.spyOn(Date, 'now').mockReturnValue(clock); };

  it('is off when never set, and payment stays required if the setting can\'t be read', async () => {
    later();
    expect(await settings.paymentsEnabled()).toBe(false);
    later();
    state.failRead = true;
    expect(await settings.paymentsEnabled()).toBe(true);
    expect(await settings.extraEmailsEnabled()).toBe(false);
    vi.restoreAllMocks();
  });

  it('turns on and off', async () => {
    await settings.setPaymentsEnabled(true);
    expect(await settings.paymentsEnabled()).toBe(true);
    await settings.setPaymentsEnabled(false);
    expect(await settings.paymentsEnabled()).toBe(false);
  });

  it('off: members see no membership details and count as active', () => {
    for (const map of [toOwnProfile, toSessionUser]) {
      expect(map(unpaid, false)).toMatchObject({ membershipActive: true, membershipExpiry: null, canRenew: false });
      expect(map(paid, false)).toMatchObject({ membershipActive: true, membershipExpiry: null, canRenew: false });
    }
  });

  it('on: membership details are shown as before', () => {
    expect(toOwnProfile(unpaid, true)).toMatchObject({ membershipActive: false, membershipExpiry: null });
    expect(toSessionUser(paid, true)).toMatchObject({ membershipActive: true, membershipExpiry: paid.membershipExpiry });
  });
});

describe('extra emails switch', () => {
  beforeEach(async () => {
    state.rows = {}; state.failRead = false; state.emailLog = [];
    await settings.setExtraEmailsEnabled(false);
    process.env.BREVO_API_KEY = 'test-key';
    globalThis.fetch = vi.fn(async () => ({ ok: true, json: async () => ({}) }));
  });

  it('off: codes are still sent', async () => {
    await email.sendOtpEmail('a@test.local', '123456');
    await email.sendPasswordResetEmail('a@test.local', '654321');
    await email.sendAccountExistsEmail('a@test.local', 'A', false);
    expect(globalThis.fetch).toHaveBeenCalledTimes(3);
    expect(state.emailLog.map((e) => e.status)).toEqual(['SENT', 'SENT', 'SENT']);
  });

  it('off: welcome, approved and forwarded emails are skipped', async () => {
    await email.sendWelcomeEmail('a@test.local', 'A');
    await email.sendApprovalEmail('a@test.local', 'A');
    await email.sendApplicationForwardedEmail('a@test.local', 'A', 'Engineer', 'Acme', 'B');
    expect(await email.sendAccountAddedEmail('a@test.local', 'A', 'https://x/set', 7)).toBe(false);
    expect(await email.sendInvitationEmail('a@test.local', 'CODE1')).toBe(false);
    expect(globalThis.fetch).not.toHaveBeenCalled();
    expect(state.emailLog.every((e) => e.status === 'SKIPPED')).toBe(true);
  });

  it('on: they are sent again', async () => {
    await settings.setExtraEmailsEnabled(true);
    await email.sendWelcomeEmail('a@test.local', 'A');
    expect(globalThis.fetch).toHaveBeenCalledTimes(1);
  });
});
