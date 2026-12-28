import { beforeEach, describe, expect, it, vi } from 'vitest';

// GET /api/users/resume: a member opens their own profile resume (View button on Profile).
const state = { user: null };
vi.mock('@/lib/db', () => ({ default: {} }));
vi.mock('@/lib/auth', () => ({
  requireUser: vi.fn(async () => {
    if (!state.user) {
      const { HttpError } = await import('@/lib/http');
      throw new HttpError(401, 'Please sign in.', 'UNAUTHORIZED');
    }
    return state.user;
  }),
}));
vi.mock('@/lib/rate-limit', () => ({ rateLimit: vi.fn(async () => {}) }));
vi.mock('@/lib/resumeParser', () => ({ processProfileResume: vi.fn() }));
vi.mock('@/lib/storage', () => ({
  getFile: vi.fn(async (key) => (key === 'profiles/abc' ? new TextEncoder().encode('%PDF-1.4 test') : null)),
  getLegacyResume: vi.fn(async () => null),
}));

const { GET } = await import('@/app/api/users/resume/route.js');
const { getFile } = await import('@/lib/storage');
const call = () => GET(new Request('http://localhost/api/users/resume'));

describe('own resume', () => {
  beforeEach(() => { state.user = null; vi.mocked(getFile).mockClear(); });

  it('streams the signed-in member’s own file, never cached, never a public link', async () => {
    state.user = { id: 'u1', resumeFileKey: 'profiles/abc', resumeFileUrl: 'cv.pdf' };
    const res = await call();
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toBe('application/pdf');
    expect(res.headers.get('cache-control')).toBe('private, no-store');
    expect(new TextDecoder().decode(await res.arrayBuffer())).toMatch(/^%PDF/);
    expect(getFile).toHaveBeenCalledWith('profiles/abc');
  });

  it('only ever reads the key of the signed-in member (no id in the request)', async () => {
    state.user = { id: 'u2', resumeFileKey: 'profiles/other', resumeFileUrl: 'x.pdf' };
    const res = await call();
    expect(getFile).toHaveBeenCalledWith('profiles/other');
    expect(res.status).toBe(404);
  });

  it('404 when there is no resume', async () => {
    state.user = { id: 'u3', resumeFileKey: null, resumeFileUrl: null };
    expect((await call()).status).toBe(404);
  });

  it('refuses visitors who are not signed in', async () => {
    expect((await call()).status).toBe(401);
  });
});
