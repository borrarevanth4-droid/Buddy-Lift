import { beforeEach, describe, expect, it, vi } from 'vitest';

// Admin → Jobs: who posted which referral and when, who applied and when. Admins only, and only
// names, emails, statuses and times (no resumes, phones or match details).
const state = { admin: true, query: null };
vi.mock('@/lib/auth', () => ({
  requireAdmin: vi.fn(async () => {
    if (!state.admin) {
      const { HttpError } = await import('@/lib/http');
      throw new HttpError(403, 'Admins only.', 'FORBIDDEN');
    }
    return { id: 'admin' };
  }),
}));
vi.mock('@/lib/db', () => ({
  default: {
    job: {
      findMany: vi.fn(async (query) => {
        state.query = query;
        return [{
          id: 'j1', title: 'Backend Engineer', companyName: 'Acme', location: 'Pune', isActive: true,
          createdAt: new Date('2026-12-01T10:30:00Z'),
          postedBy: { id: 'u1', fullName: 'Poster One', email: 'poster@example.com' },
          applications: [{
            id: 'a1', status: 'APPLIED', createdAt: new Date('2026-12-02T09:00:00Z'), updatedAt: new Date('2026-12-02T09:00:00Z'),
            applicant: { id: 'u2', fullName: 'Applicant Two', email: 'applicant@example.com' },
          }],
        }];
      }),
    },
  },
}));

const { GET } = await import('@/app/api/admin/jobs/route.js');
const call = () => GET(new Request('http://localhost/api/admin/jobs'));

describe('admin jobs and applications', () => {
  beforeEach(() => { state.admin = true; state.query = null; });

  it('is for admins only', async () => {
    state.admin = false;
    expect((await call()).status).toBe(403);
  });

  it('lists who posted and who applied, with dates and times', async () => {
    const { data } = await (await call()).json();
    expect(data[0]).toMatchObject({
      title: 'Backend Engineer', company: 'Acme', postedAt: '2026-12-01T10:30:00.000Z',
      postedBy: { name: 'Poster One', email: 'poster@example.com' },
    });
    expect(data[0].applications[0]).toMatchObject({
      status: 'APPLIED', appliedAt: '2026-12-02T09:00:00.000Z', applicant: { name: 'Applicant Two', email: 'applicant@example.com' },
    });
  });

  it('never asks the database for resumes, phones or match details', async () => {
    await call();
    const asked = JSON.stringify(state.query);
    for (const field of ['resume', 'phoneNumber', 'aiMatch', 'aiInsight', 'passwordHash', 'contactEmail', 'linkedinUrl']) {
      expect(asked).not.toContain(field);
    }
  });
});
