import { describe, expect, it } from 'vitest';
import { createJobSchema, jobSkillFields, withPosterSkills } from '@/lib/jobs';

describe('skills the poster adds on the Post a Referral form', () => {
  const fromDescription = { required: ['Python'], preferred: ['Kafka', 'Docker'], minYears: 2, maxYears: null };

  it('puts the poster\'s skills first, keeps the description\'s, and drops duplicates', () => {
    const r = withPosterSkills(fromDescription, ['SIEM', 'python', 'Docker', 'Splunk']);
    expect(r.required).toEqual(['SIEM', 'Python', 'Docker', 'Splunk']);
    expect(r.preferred).toEqual(['Kafka']); // Docker was added by the poster, so it's required now
    expect(r.minYears).toBe(2);
    // Shown as typed; matched under the dictionary's name too ("Splunk" is grouped with Prometheus).
    expect(jobSkillFields(r).skillKeys).toEqual(expect.arrayContaining(['siem', 'python', 'kafka', 'splunk', 'prometheus']));
  });

  it('changes nothing when the poster adds no skills', () => {
    expect(withPosterSkills(fromDescription, [])).toBe(fromDescription);
  });

  it('validates the list', () => {
    const base = { title: 'SOC Analyst L1', companyName: 'Blusapphire' };
    expect(createJobSchema.parse(base).skills).toEqual([]);
    expect(createJobSchema.parse({ ...base, skills: ['  SIEM  '] }).skills).toEqual(['SIEM']);
    expect(createJobSchema.safeParse({ ...base, skills: ['x'.repeat(51)] }).success).toBe(false);
    expect(createJobSchema.safeParse({ ...base, skills: Array.from({ length: 31 }, (_, i) => `S${i}`) }).success).toBe(false);
  });
});
