import { beforeEach, describe, expect, it, vi } from 'vitest';

// Onboarding starts with the resume: POST /api/users/onboard/resume stores it and returns the details
// that fill in the form, without finishing onboarding. POST /api/users/onboard then needs a resume.
const state = { user: null, text: '', updates: [] };
vi.mock('@/lib/db', () => ({
  default: {
    user: {
      update: vi.fn(async ({ data }) => { state.updates.push(data); return { ...state.user, ...data }; }),
    },
  },
}));
vi.mock('@/lib/auth', () => ({ requireUser: vi.fn(async () => state.user) }));
vi.mock('@/lib/rate-limit', () => ({ rateLimit: vi.fn(async () => {}) }));
vi.mock('@/lib/pdf', () => ({
  readResumeUpload: vi.fn(async () => new Uint8Array([1])),
  parsePdf: vi.fn(async () => ({ text: state.text, links: ['https://www.linkedin.com/in/priya-s'] })),
}));
vi.mock('@/lib/storage', () => ({ putFile: vi.fn(async () => {}), resumeKey: () => 'profiles/k1' }));
vi.mock('@/lib/settings', () => ({ paymentsEnabled: vi.fn(async () => false), extraEmailsEnabled: vi.fn(async () => false) }));
vi.mock('next/server', () => ({ after: vi.fn() }));

const { POST: uploadResume } = await import('@/app/api/users/onboard/resume/route.js');
const { POST: onboard } = await import('@/app/api/users/onboard/route.js');

const form = (entries) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(entries)) f.append(k, v);
  return new Request('http://localhost/api/users/onboard', { method: 'POST', body: f });
};
const pdf = () => new File(['%PDF-1.4'], 'Priya CV.pdf', { type: 'application/pdf' });

const RESUME = `Priya Sharma
priya@example.com | +91 98765 43210 | Hyderabad
Senior Software Engineer
EXPERIENCE
Senior Software Engineer | Acme Technologies Pvt Ltd Jan 2021 – Present
- Built services in Java and Kafka on AWS
EDUCATION
B.Tech 2016 – 2020`;

describe('onboarding: resume first', () => {
  beforeEach(() => {
    state.user = { id: 'u1', email: 'p@example.com', role: 'INVITED', skills: [], pastSkills: [], resumeParsed: false, resumeFileKey: null, resumeFileUrl: null };
    state.text = RESUME;
    state.updates = [];
  });

  it('returns the details read from the resume and saves skills, without finishing onboarding', async () => {
    const res = await uploadResume(form({ resume: pdf() }));
    const body = await res.json();
    expect(res.status).toBe(200);
    expect(body.textFound).toBe(true);
    expect(body.details).toEqual({
      fullName: 'Priya Sharma',
      phoneNumber: '+91 98765 43210',
      linkedinUrl: 'https://www.linkedin.com/in/priya-s',
      location: 'Hyderabad',
      designation: 'Senior Software Engineer',
      currentCompany: 'Acme Technologies Pvt Ltd',
    });
    expect(body.skills).toEqual(expect.arrayContaining(['Java', 'Kafka', 'AWS']));
    const saved = state.updates[0];
    expect(saved).toMatchObject({ resumeFileKey: 'profiles/k1', resumeFileUrl: 'Priya CV.pdf' });
    // Only resume fields: the profile itself and "onboarded" wait for the member to confirm.
    expect(saved).not.toHaveProperty('resumeParsed');
    expect(saved).not.toHaveProperty('fullName');
    expect(saved).not.toHaveProperty('phoneNumber');
  });

  it('says when a scanned PDF has no text, then reads the OCR text the browser sends', async () => {
    state.text = '';
    const first = await (await uploadResume(form({ resume: pdf() }))).json();
    expect(first.textFound).toBe(false);
    state.user.resumeFileKey = 'profiles/k1';
    const res = await uploadResume(form({ ocrText: RESUME }));
    const body = await res.json();
    expect(res.status).toBe(200);
    expect(body.details).toMatchObject({ fullName: 'Priya Sharma', currentCompany: 'Acme Technologies Pvt Ltd' });
    expect(state.updates.at(-1)).not.toHaveProperty('resumeFileKey');
  });

  it('refuses OCR text when no resume was uploaded', async () => {
    const res = await uploadResume(form({ ocrText: RESUME }));
    expect(res.status).toBe(400);
  });

  it('onboarding cannot finish without a resume', async () => {
    const res = await onboard(form({ firstName: 'Priya', lastName: 'Sharma', phoneNumber: '+91 98765 43210', company: 'Acme', designation: 'SDE', location: 'Hyderabad' }));
    expect(res.status).toBe(400);
    expect((await res.json()).code).toBe('MISSING_FILE');
    expect(state.updates).toHaveLength(0);
  });
});
