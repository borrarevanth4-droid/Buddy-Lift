import { beforeEach, describe, expect, it, vi } from 'vitest';

// Fixes from the December 2026 code review: each test fails on the old code.
const state = { app: null, job: null, updated: null };
vi.mock('@/lib/db', () => ({
  default: {
    job: {
      findUnique: vi.fn(async () => state.job),
      update: vi.fn(async ({ data }) => { state.updated = data; return { ...state.job, ...data, postedBy: {} }; }),
    },
    jobLinkReport: { deleteMany: vi.fn(async () => {}) },
  },
}));
vi.mock('@/lib/auth', () => ({ requireUser: vi.fn(async () => ({ id: 'poster' })) }));
vi.mock('@/lib/rate-limit', () => ({ rateLimit: vi.fn(async () => {}) }));
vi.mock('@/lib/aiMatch', () => ({ quietly: () => () => {}, scoreJob: vi.fn() }));
vi.mock('next/server', () => ({ after: vi.fn() }));
vi.mock('@/lib/applications', () => ({ loadParticipantApplication: vi.fn(async () => ({ app: state.app })) }));
vi.mock('@/lib/storage', () => ({ getFile: vi.fn(async () => new Uint8Array([37, 80, 68, 70])), getLegacyResume: vi.fn(async () => null) }));
vi.mock('@/lib/mappers', () => ({ posterSelect: {}, toJobView: (j) => ({ id: j.id }) }));

const { assertCanSignIn } = await import('../../src/lib/login.js');
const { extractSkills, extractJobSkills } = await import('../../src/lib/extract.js');
const resumeRoute = await import('../../src/app/api/applications/[id]/resume/route.js');
const jobRoute = await import('../../src/app/api/jobs/[id]/route.js');

const put = (body) => jobRoute.PUT(new Request('http://x/api/jobs/1', { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }), { params: Promise.resolve({ id: '1' }) });
const getResume = () => resumeRoute.GET(new Request('http://x/api/applications/1/resume'), { params: Promise.resolve({ id: '1' }) });

beforeEach(() => { state.app = null; state.job = null; state.updated = null; });

describe('sign-in needs a verified email, even after approval', () => {
  const member = { isBlocked: false, rejectedAt: null, isVerified: true, role: 'USER' };
  it('an approved account whose email was never verified cannot sign in', () => {
    expect(() => assertCanSignIn({ ...member, emailVerifiedAt: null })).toThrow(expect.objectContaining({ code: 'UNVERIFIED_EMAIL' }));
  });
  it('a verified, approved member signs in; an admin made by the seed script too', () => {
    expect(() => assertCanSignIn({ ...member, emailVerifiedAt: new Date() })).not.toThrow();
    expect(() => assertCanSignIn({ ...member, role: 'ADMIN', emailVerifiedAt: null })).not.toThrow();
  });
});

describe('an "Apply on company site" click shares no resume', () => {
  it('the poster gets no resume for a click', async () => {
    state.app = { status: 'CLICKED_APPLY', resumeFileKey: null, resumeFileUrl: null, applicant: { resumeFileKey: 'profiles/x.pdf' } };
    expect((await getResume()).status).toBe(404);
  });
  it('a real application still serves the resume', async () => {
    state.app = { status: 'APPLIED', resumeFileKey: null, resumeFileUrl: null, applicant: { resumeFileKey: 'profiles/x.pdf' } };
    expect((await getResume()).status).toBe(200);
  });
});

describe('editing a job keeps the skills the poster added', () => {
  const job = { id: '1', postedById: 'poster', title: 'Backend Engineer', jobDescription: 'Build APIs with Node.js.', experienceRange: '2-4 years', skillsRequired: ['Kubernetes', 'Node.js'], tags: ['Kubernetes', 'Node.js'] };
  it('a description edit keeps a hand-added skill the text never mentions', async () => {
    state.job = job;
    await put({ jobDescription: 'Build APIs with Node.js and PostgreSQL.' });
    expect(state.updated.skillsRequired).toEqual(expect.arrayContaining(['Kubernetes', 'Node.js', 'PostgreSQL']));
    expect(state.updated).not.toHaveProperty('skills');
  });
  it('skills sent with the edit replace the hand-added ones', async () => {
    state.job = job;
    await put({ skills: ['Go'] });
    expect(state.updated.skillsRequired[0]).toBe('Go');
    expect(state.updated.skillsRequired).not.toContain('Kubernetes');
  });
});

describe('words, emails and "no X" are not read as skills', () => {
  it('"less than 30 days" is not Sass, "hr@acme.com" is not Recruitment', () => {
    expect(extractSkills('Notice period less than 30 days. Send CVs to hr@acme.com')).toEqual([]);
    expect(extractSkills('Styles in SCSS or Less.js')).toContain('Sass');
  });
  it('"No Java required" and "Python is not required" rule the skill out', () => {
    const { required, preferred } = extractJobSkills('Frontend Developer', 'React and TypeScript.\nNo Java required.\nPython is not required.');
    expect([...required, ...preferred]).not.toContain('Java');
    expect([...required, ...preferred]).not.toContain('Python');
    expect(required).toEqual(expect.arrayContaining(['React', 'TypeScript']));
  });
});
