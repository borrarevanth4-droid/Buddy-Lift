import { beforeEach, describe, expect, it, vi } from 'vitest';

// Admin "Restore" for a removed member, and the Removed members list.
const state = { admin: null, user: null, updates: [], emails: [], list: [] };
vi.mock('@/lib/db', () => ({
  default: {
    user: {
      findFirst: vi.fn(async ({ where }) => (state.user && where.id === state.user.id && state.user.deletedAt ? state.user : null)),
      update: vi.fn(async (args) => { state.updates.push(args); return {}; }),
      findMany: vi.fn(async () => state.list),
    },
  },
}));
vi.mock('@/lib/auth', () => ({
  requireAdmin: vi.fn(async () => {
    if (!state.admin) {
      const { HttpError } = await import('@/lib/http');
      throw new HttpError(403, 'Admins only.', 'FORBIDDEN');
    }
    return state.admin;
  }),
}));
vi.mock('@/lib/userLog', () => ({ logUser: vi.fn(async () => {}) }));
vi.mock('@/lib/email', () => ({
  sendAccountRestoredEmail: vi.fn(),
  sendSafely: vi.fn(async (fn, to) => { state.emails.push(to); }),
}));

const { POST } = await import('@/app/api/admin/users/[id]/restore/route.js');
const { GET } = await import('@/app/api/admin/users/removed/route.js');
const ID = '723acca5-d5e0-4f1b-ab6d-b17ee3270654';
const restore = (id = ID) => POST(new Request(`http://localhost/api/admin/users/${id}/restore`, { method: 'POST' }), { params: Promise.resolve({ id }) });

describe('restore a removed member', () => {
  beforeEach(() => {
    state.admin = { id: 'admin-1' };
    state.user = { id: ID, email: 'member@example.com', fullName: 'Member', role: 'USER', isVerified: true, deletedAt: new Date() };
    state.updates = []; state.emails = []; state.list = [];
  });

  it('brings the account back, unblocked, and emails the member', async () => {
    const res = await restore();
    expect(res.status).toBe(200);
    expect(state.updates[0]).toEqual({ where: { id: ID }, data: { deletedAt: null, isBlocked: false } });
    expect(state.emails).toEqual(['member@example.com']);
  });

  it('does not email a pending request (it goes back to Pending)', async () => {
    state.user.isVerified = false;
    expect((await restore()).status).toBe(200);
    expect(state.emails).toEqual([]);
  });

  it('404 for a member who was not removed', async () => {
    state.user.deletedAt = null;
    expect((await restore()).status).toBe(404);
    expect(state.updates).toEqual([]);
  });

  it('never restores admin accounts', async () => {
    state.user.role = 'ADMIN';
    expect((await restore()).status).toBe(403);
    expect(state.updates).toEqual([]);
  });

  it('is admin-only', async () => {
    state.admin = null;
    expect((await restore()).status).toBe(403);
    expect((await GET(new Request('http://localhost/api/admin/users/removed'))).status).toBe(403);
  });

  it('lists removed members with only name, email and date', async () => {
    const when = new Date('2026-12-02T15:01:12Z');
    state.list = [{ id: ID, fullName: 'Member', email: 'member@example.com', deletedAt: when }];
    const body = await (await GET(new Request('http://localhost/api/admin/users/removed'))).json();
    const rows = Array.isArray(body) ? body : body.data;
    expect(rows).toEqual([{ id: ID, fullName: 'Member', email: 'member@example.com', removedAt: when.toISOString() }]);
  });
});
