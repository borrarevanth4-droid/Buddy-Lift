import { beforeEach, describe, expect, it, vi } from 'vitest';

// The admin "approval for new sign-ups" switch: off lets verified sign-ups in (straight to payment),
// on (the default) keeps them waiting. Rejected, blocked and unverified people never get in.
const state = { setting: null, updates: [], logs: [] };
vi.mock('@/lib/db', () => ({
  default: {
    appSetting: {
      findUnique: vi.fn(async () => state.setting),
      upsert: vi.fn(async ({ create }) => { state.setting = create; }),
    },
    user: { update: vi.fn(async ({ where, data }) => { state.updates.push({ where, data }); return { id: where.id, ...data }; }) },
  },
}));
vi.mock('@/lib/invitations', () => ({ uniqueMemberCode: vi.fn(async () => 'BL-NEW1') }));
vi.mock('@/lib/userLog', () => ({ logUser: vi.fn(async (id, action) => { state.logs.push(action); }) }));
vi.mock('@/lib/auth', () => ({ setSessionCookie: vi.fn(), signSession: vi.fn() }));

const { admitIfOpen, assertCanSignIn } = await import('@/lib/login');
const { approvalRequired, setApprovalRequired } = await import('@/lib/settings');
const waiting = { id: 'u1', role: 'INVITED', isVerified: false, emailVerifiedAt: new Date(), rejectedAt: null, isBlocked: false, deletedAt: null };

describe('approval switch', () => {
  beforeEach(() => { state.setting = null; state.updates = []; state.logs = []; });

  it('is on by default', async () => {
    expect(await approvalRequired()).toBe(true);
    expect(await admitIfOpen(waiting)).toBe(waiting);
    expect(state.updates).toEqual([]);
    expect(() => assertCanSignIn(waiting)).toThrow(/pending admin approval/);
  });

  it('off: a verified sign-up is approved and can sign in', async () => {
    await setApprovalRequired(false);
    const user = await admitIfOpen(waiting);
    expect(user.isVerified).toBe(true);
    expect(state.updates[0].data).toMatchObject({ isVerified: true, invitationCode: 'BL-NEW1' });
    expect(state.logs).toEqual(['AUTO_APPROVED']);
    expect(() => assertCanSignIn({ ...waiting, ...user })).not.toThrow();
  });

  for (const [name, user] of [
    ['email not verified', { ...waiting, emailVerifiedAt: null }],
    ['rejected', { ...waiting, rejectedAt: new Date() }],
    ['blocked', { ...waiting, isBlocked: true }],
    ['removed', { ...waiting, deletedAt: new Date() }],
  ]) {
    it(`off: ${name} stays out`, async () => {
      await setApprovalRequired(false);
      expect(await admitIfOpen(user)).toBe(user);
      expect(state.updates).toEqual([]);
    });
  }
});
