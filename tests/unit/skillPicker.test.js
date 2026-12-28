import { describe, expect, it } from 'vitest';
import { addSkill, initialPicker, moveSkill, MAX_SKILLS } from '@/utils/skillPicker';
import { withoutSkills } from '@/lib/skills';

describe('initialPicker', () => {
  it('keeps every resume skill, trimmed, without case-insensitive duplicates', () => {
    expect(initialPicker([' React ', 'react', 'Node.js', '', null, 'AWS'])).toEqual({ keep: ['React', 'Node.js', 'AWS'], drop: [] });
  });

  it('starts past skills in "drop"; a skill in both lists counts as current', () => {
    expect(initialPicker(['Python', 'LLMs'], ['Java', 'python', ' Spring '])).toEqual({ keep: ['Python', 'LLMs'], drop: ['Java', 'Spring'] });
  });

  it('handles a missing list', () => {
    expect(initialPicker(undefined)).toEqual({ keep: [], drop: [] });
  });

  it('puts skills past the limit in "drop" so none are lost silently', () => {
    const many = Array.from({ length: MAX_SKILLS + 3 }, (_, i) => `Skill ${i}`);
    const s = initialPicker(many);
    expect(s.keep).toHaveLength(MAX_SKILLS);
    expect(s.drop).toEqual(['Skill 50', 'Skill 51', 'Skill 52']);
  });
});

describe('moveSkill', () => {
  const start = { keep: ['React', 'Excel', 'AWS'], drop: [] };

  it('moves a kept skill to "drop" and back, appending at the end', () => {
    const dropped = moveSkill(start, 'Excel');
    expect(dropped).toEqual({ keep: ['React', 'AWS'], drop: ['Excel'] });
    expect(moveSkill(dropped, 'Excel')).toEqual({ keep: ['React', 'AWS', 'Excel'], drop: [] });
  });

  it('moves to an explicit zone, and dropping on the same zone changes nothing', () => {
    expect(moveSkill(start, 'React', 'drop')).toEqual({ keep: ['Excel', 'AWS'], drop: ['React'] });
    expect(moveSkill(start, 'React', 'keep')).toBe(start);
  });

  it('matches case-insensitively and ignores unknown skills', () => {
    expect(moveSkill(start, 'aws').drop).toEqual(['AWS']);
    expect(moveSkill(start, 'Rust')).toBe(start);
  });

  it('will not push "keep" past the limit', () => {
    const full = { keep: Array.from({ length: MAX_SKILLS }, (_, i) => `S${i}`), drop: ['Extra'] };
    expect(moveSkill(full, 'Extra')).toBe(full);
  });
});

describe('addSkill', () => {
  const start = { keep: ['React'], drop: ['Excel'] };

  it('adds a new skill to "keep"', () => {
    expect(addSkill(start, '  Docker ')).toEqual({ state: { keep: ['React', 'Docker'], drop: ['Excel'] }, error: null });
  });

  it('moves a dropped skill back instead of duplicating it', () => {
    expect(addSkill(start, 'excel').state).toEqual({ keep: ['React', 'Excel'], drop: [] });
  });

  it('rejects duplicates, overlong names and a full list; ignores blanks', () => {
    expect(addSkill(start, 'REACT').error).toMatch(/already/);
    expect(addSkill(start, 'x'.repeat(51)).error).toMatch(/under 50/);
    const full = { keep: Array.from({ length: MAX_SKILLS }, (_, i) => `S${i}`), drop: [] };
    expect(addSkill(full, 'New').error).toMatch(/up to 50/);
    expect(addSkill(start, '   ')).toEqual({ state: start, error: null });
  });
});

describe('withoutSkills', () => {
  it('drops past skills case-insensitively and keeps the order', () => {
    expect(withoutSkills(['Python', 'Java', 'LLMs', ' spring '], ['java', 'Spring'])).toEqual(['Python', 'LLMs']);
    expect(withoutSkills(['Python'], [])).toEqual(['Python']);
  });
});
