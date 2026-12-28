import { beforeEach, describe, expect, it, vi } from 'vitest';

// Years of experience from an uploaded resume: read when the resume shows them; otherwise kept from
// the profile, or unknown (null). Never 0 for "not stated", which told members "you have 0 years".
const state = { text: '' };
vi.mock('@/lib/pdf', () => ({
  readResumeUpload: vi.fn(async () => new Uint8Array([1])),
  parsePdfText: vi.fn(async () => state.text),
  parsePdf: vi.fn(async () => ({ text: state.text, links: [] })),
}));
vi.mock('@/lib/storage', () => ({ putFile: vi.fn(async () => {}), resumeKey: () => 'profiles/k' }));

const { processProfileResume } = await import('@/lib/resumeParser');
const { extractResumeProfile } = await import('@/lib/extract');
const upload = { name: 'cv.pdf' };

describe('resume years of experience', () => {
  beforeEach(() => { state.text = ''; });

  it('reads job date ranges with real dashes (Jan 2022 to Dec 2026 = 4 y 11 m, rounded to 5)', () => {
    const text = 'Experience\nRazorpay — Frontend Developer (2023–now)\nMindtree — Software Engineer (2022–2023)\nEducation\nB.Tech (2022)';
    expect(extractResumeProfile(text, new Date('2026-12-11')).yearsOfExperience).toBe(5);
  });

  it('unknown (null), not 0, when the resume does not show it and the profile has none', async () => {
    state.text = 'Neha Kapoor\nSkills\nReact, TypeScript';
    const out = await processProfileResume({ skills: [], yearsOfExperience: null }, upload);
    expect(out.yearsOfExperience).toBeNull();
  });

  it('keeps the profile value when the resume does not show it', async () => {
    state.text = 'Skills\nReact';
    expect((await processProfileResume({ skills: [], yearsOfExperience: 3 }, upload)).yearsOfExperience).toBe(3);
  });

  it('uses the resume when it states years', async () => {
    state.text = 'Frontend developer with 5 years of experience in React.';
    expect((await processProfileResume({ skills: [], yearsOfExperience: 2 }, upload)).yearsOfExperience).toBe(5);
  });
});
