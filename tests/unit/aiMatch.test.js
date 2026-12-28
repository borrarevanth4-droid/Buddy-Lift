import { beforeEach, describe, expect, it, vi } from 'vitest';

const state = { rows: [], upserts: [], answer: null, prompts: [] };
vi.mock('@/lib/db', () => ({
  default: {
    matchInsight: {
      findMany: vi.fn(async () => state.rows),
      upsert: vi.fn(async (q) => { state.upserts.push(q); }),
    },
  },
}));
vi.mock('@/lib/ai', () => ({
  aiEnabled: () => true,
  askJson: vi.fn(async (prompt) => { state.prompts.push(prompt); return state.answer; }),
}));

const { aiProfile, inputHash, readScores, savedScores, scoreJobsFor, scoreMembersFor, withAiScore, canScore } = await import('../../src/lib/aiMatch.js');

const user = { id: 'u1', fullName: 'Borra Revanth', email: 'x@y.z', phoneNumber: '999', skills: ['React', 'Node.js'], yearsOfExperience: 3, designation: 'Developer', location: 'Hyderabad' };
const job = (id, extra = {}) => ({ id, title: 'Frontend Dev', tags: ['React'], experienceRange: '2-4 years', location: 'Hyderabad', workType: 'ONSITE', jobDescription: 'Build UI', updatedAt: new Date('2026-12-20'), ...extra });

beforeEach(() => { state.rows = []; state.upserts = []; state.answer = null; state.prompts = []; });

describe('AI match scores', () => {
  it('sends no name, email or phone to the AI', async () => {
    state.answer = { scores: [{ i: 0, score: 82, skills: 90, role: 80, experience: 70, location: 100 }] };
    await scoreJobsFor('u1', aiProfile(user), [job('j1')]);
    expect(state.prompts[0]).not.toMatch(/Borra|x@y\.z|999/);
    expect(state.prompts[0]).toMatch(/React/);
  });

  it('scores up to 15 jobs per call and saves each score', async () => {
    state.answer = { scores: Array.from({ length: 15 }, (_, i) => ({ i, score: 50 + i })) };
    await scoreJobsFor('u1', aiProfile(user), Array.from({ length: 20 }, (_, i) => job(`j${i}`)));
    expect(state.prompts).toHaveLength(2);
    expect(state.upserts.length).toBe(15 + 5);
    expect(state.upserts[0].create).toMatchObject({ userId: 'u1', jobId: 'j0', score: 50 });
  });

  it('stops when the AI is unavailable (the code score stays)', async () => {
    state.answer = null;
    await scoreJobsFor('u1', aiProfile(user), [job('j1'), job('j2')]);
    expect(state.upserts).toHaveLength(0);
  });

  it('never re-sends a pair whose saved score is current (a save that changes nothing costs no AI call)', async () => {
    const p = aiProfile(user);
    state.rows = [{ jobId: 'j1', inputHash: inputHash(p, job('j1')), score: 70, parts: {} }];
    state.answer = { scores: [{ i: 0, score: 60 }] };
    const calls = await scoreJobsFor('u1', p, [job('j1')]);
    expect(calls).toBe(0);
    expect(state.prompts).toHaveLength(0);
  });

  it('a new job is scored against many members, 15 per call, skipping members already scored', async () => {
    const members = Array.from({ length: 20 }, (_, i) => ({ id: `m${i}`, skills: ['React'], yearsOfExperience: 2, designation: 'Dev', location: 'Pune' }));
    const j = job('j9');
    state.rows = [{ userId: 'm0', inputHash: inputHash(aiProfile(members[0]), j) }];
    state.answer = { scores: Array.from({ length: 15 }, (_, i) => ({ i, score: 70 })) };
    const calls = await scoreMembersFor(j, members);
    expect(calls).toBe(2); // 19 members: 15 + 4
    expect(state.upserts.some((u) => u.create.userId === 'm0')).toBe(false);
    expect(state.prompts[0]).toMatch(/one job/);
  });

  it('ignores malformed entries and clamps scores', () => {
    const m = readScores({ scores: [{ i: 0, score: 140 }, { i: 9, score: 50 }, { i: 1, score: 'x' }, { i: 'a', score: 3 }] }, 2);
    expect([...m.keys()]).toEqual([0]);
    expect(m.get(0).score).toBe(100);
  });

  it('reuses a saved score only while the profile and job are unchanged', async () => {
    const p = aiProfile(user);
    const j = job('j1');
    state.rows = [{ jobId: 'j1', inputHash: inputHash(p, j), score: 77, parts: { skills: 80 } }];
    expect((await savedScores('u1', p, [j])).get('j1').score).toBe(77);
    // A change to what the AI sees makes the score stale...
    expect((await savedScores('u1', p, [job('j1', { title: 'Backend Dev' })])).size).toBe(0);
    expect((await savedScores('u1', aiProfile({ ...user, skills: ['Java'] }), [j])).size).toBe(0);
    // ...but a counter moving updatedAt (an "Apply on company site" click) does not.
    expect((await savedScores('u1', p, [job('j1', { updatedAt: new Date('2026-12-28'), applyClickCount: 5 })])).get('j1').score).toBe(77);
  });

  it('a missing or non-numeric score is no score, never 0', () => {
    const m = readScores({ scores: [{ i: 0, score: null }, { i: 1, score: '' }, { i: 2, score: true }, { i: 3, score: '64', skills: null }] }, 4);
    expect([...m.keys()]).toEqual([3]);
    expect(m.get(3)).toMatchObject({ score: 64, parts: { skills: null } });
  });

  it('puts the AI score on a feed item, or marks it as the code score', () => {
    const item = { matchScore: 40, matchInsight: { label: 'Low match', breakdown: { skills: 30, role: 50, experience: 60, location: 100 } } };
    const ai = withAiScore(item, { score: 85, parts: { skills: 90, role: 80, experience: 70, location: 100 } });
    expect(ai).toMatchObject({ matchScore: 85, scoredBy: 'ai', matchInsight: { label: 'Excellent match', breakdown: { skills: 90 } } });
    expect(withAiScore(item, undefined)).toMatchObject({ matchScore: 40, scoredBy: 'rules' });
  });

  it('needs skills or a role to score', () => {
    expect(canScore(aiProfile({ skills: [] }))).toBe(false);
    expect(canScore(aiProfile({ skills: [], designation: 'Designer' }))).toBe(true);
  });
});
