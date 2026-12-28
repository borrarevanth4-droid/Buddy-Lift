import { beforeEach, describe, expect, it, vi } from 'vitest';

const state = { user: null, created: null, updated: null, approvalRequired: true };
vi.mock('@/lib/db', () => ({
  default: {
    user: {
      findUnique: vi.fn(async () => state.user),
      create: vi.fn(async ({ data }) => { state.created = { id: 'new1', isBlocked: false, ...data }; return state.created; }),
      update: vi.fn(async ({ data }) => { state.updated = { ...(state.updated || state.user || state.created), ...data }; return state.updated; }),
    },
  },
}));
vi.mock('@/lib/invitations', () => ({ resolveInviteCode: vi.fn(async (c) => ({ code: c.toUpperCase() })), markInvitationUsed: vi.fn(async () => {}), uniqueMemberCode: vi.fn(async () => 'BL-NEW1') }));
vi.mock('@/lib/userLog', () => ({ logUser: vi.fn(async () => {}) }));
vi.mock('@/lib/settings', () => ({ approvalRequired: vi.fn(async () => state.approvalRequired), paymentsEnabled: vi.fn(async () => false) }));
vi.mock('@/lib/auth', () => ({ setSessionCookie: vi.fn(), signSession: vi.fn() }));

const { userForGoogle } = await import('../../src/lib/googleSignIn.js');
const g = (extra = {}) => ({ email: 'a@b.com', emailVerified: true, name: 'Asha Rao', ...extra });

beforeEach(() => { state.user = null; state.created = null; state.updated = null; state.approvalRequired = true; });

describe('Continue with Google', () => {
  it('refuses a Google account whose email Google has not verified', async () => {
    await expect(userForGoogle(g({ emailVerified: false }))).rejects.toMatchObject({ code: 'GOOGLE_EMAIL_UNVERIFIED' });
  });

  it('a new email becomes a sign-up with the email verified, still waiting for approval when approval is on', async () => {
    await expect(userForGoogle(g())).rejects.toMatchObject({ code: 'ACCOUNT_PENDING' });
    expect(state.created).toMatchObject({ email: 'a@b.com', fullName: 'Asha Rao', role: 'INVITED', isVerified: false });
    expect(state.created.emailVerifiedAt).toBeInstanceOf(Date);
    expect(state.created.passwordHash).toBeUndefined();
  });

  it('with approval off (the test site) a new member is approved and signed in', async () => {
    state.approvalRequired = false;
    const user = await userForGoogle(g());
    expect(user.isVerified).toBe(true);
  });

  it('an unverified sign-up taken over with Google loses the password someone else may have set', async () => {
    state.approvalRequired = false;
    state.user = { id: 'u9', email: 'a@b.com', role: 'INVITED', isVerified: false, emailVerifiedAt: null, isBlocked: false, passwordHash: 'h', sessionVersion: 0 };
    await userForGoogle(g());
    const { default: prisma } = await import('@/lib/db');
    const takeover = prisma.user.update.mock.calls.map(([arg]) => arg.data).find((d) => 'passwordHash' in d);
    expect(takeover).toMatchObject({ passwordHash: null, sessionVersion: { increment: 1 } });
    expect(takeover.emailVerifiedAt).toBeInstanceOf(Date);
  });

  it('keeps the invite code from the invite link', async () => {
    await userForGoogle(g(), { inviteCode: 'ab12cd' }).catch(() => {});
    expect(state.created).toMatchObject({ invitedByCode: 'AB12CD', joinedVia: 'INVITE_LINK' });
  });

  it('an existing approved member is signed in to their own account (no second account)', async () => {
    state.user = { id: 'u1', email: 'a@b.com', role: 'USER', isVerified: true, emailVerifiedAt: new Date(), isBlocked: false };
    const user = await userForGoogle(g());
    expect(user.id).toBe('u1');
    expect(state.created).toBeNull();
  });

  it('blocked, rejected, removed and admin accounts are refused', async () => {
    state.user = { id: 'u1', role: 'USER', isVerified: true, emailVerifiedAt: new Date(), isBlocked: true };
    await expect(userForGoogle(g())).rejects.toMatchObject({ code: 'ACCOUNT_BLOCKED' });
    state.user = { id: 'u1', role: 'INVITED', isVerified: false, emailVerifiedAt: new Date(), rejectedAt: new Date(), isBlocked: false };
    await expect(userForGoogle(g())).rejects.toMatchObject({ code: 'ACCOUNT_REJECTED' });
    state.user = { id: 'u1', role: 'USER', deletedAt: new Date() };
    await expect(userForGoogle(g())).rejects.toMatchObject({ code: 'ACCOUNT_REMOVED' });
    state.user = { id: 'u1', role: 'ADMIN', isVerified: true, emailVerifiedAt: new Date() };
    await expect(userForGoogle(g())).rejects.toMatchObject({ code: 'ADMIN_PASSWORD_ONLY' });
  });

  it('an unverified sign-up is marked verified by Google', async () => {
    state.user = { id: 'u2', role: 'INVITED', isVerified: false, emailVerifiedAt: null, isBlocked: false };
    await userForGoogle(g()).catch(() => {});
    expect(state.updated.emailVerifiedAt).toBeInstanceOf(Date);
  });
});
