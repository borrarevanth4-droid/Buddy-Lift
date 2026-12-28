import { describe, expect, it } from 'vitest';
import { suggestSkills } from '@/utils/skillSuggest';
import { placeSkill } from '@/utils/skillPicker';

describe('skill suggestions', () => {
  it('suggests known skills from what is typed, aliases included', () => {
    expect(suggestSkills('react')[0]).toBe('React');
    expect(suggestSkills('js')).toContain('JavaScript');
    expect(suggestSkills('post')).toContain('PostgreSQL');
    expect(suggestSkills('type')[0]).toBe('TypeScript');
    expect(suggestSkills('')).toEqual([]);
    expect(suggestSkills('zzzz-not-a-skill')).toEqual([]);
  });
  it('skips skills already chosen and stays short', () => {
    expect(suggestSkills('react', ['React'])).not.toContain('React');
    expect(suggestSkills('a').length).toBeLessThanOrEqual(6);
  });
});

describe('drag to reorder or move', () => {
  const s = { keep: ['React', 'Node.js', 'SQL'], drop: ['Java'] };
  it('reorders within a box', () => {
    expect(placeSkill(s, 'SQL', 'keep', 'React').keep).toEqual(['SQL', 'React', 'Node.js']);
    expect(placeSkill(s, 'React', 'keep', null).keep).toEqual(['Node.js', 'SQL', 'React']);
  });
  it('moves across boxes at the drop position', () => {
    const n = placeSkill(s, 'Java', 'keep', 'Node.js');
    expect(n).toEqual({ keep: ['React', 'Java', 'Node.js', 'SQL'], drop: [] });
    expect(placeSkill(s, 'React', 'drop').drop).toEqual(['Java', 'React']);
  });
  it('ignores unknown skills and dropping on itself', () => {
    expect(placeSkill(s, 'Rust', 'keep')).toBe(s);
    expect(placeSkill(s, 'SQL', 'keep', 'SQL')).toBe(s);
  });
});
