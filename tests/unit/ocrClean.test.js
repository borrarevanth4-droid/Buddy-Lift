import { describe, expect, it } from 'vitest';
import { cleanOcrText } from '@/utils/ocrClean';

// Lines like those OCR read from a designed job poster (icons, ₹ read as ¥).
const POSTER = [
  'Lead Cloud Engineer (AWS / Azure)',
  '0 > 1 Up to ¥35—40 LPA 100% Remote —',
  '© Role Overview £3 Key Responsibilities',
  '& Mandatory Technical skills | ®) Preferred Certifications [| "@- Additional Skills',
  '= | © ® ~',
  'Migration & Support - Plan and execute large-scale migrations',
].join('\n');

describe('cleanOcrText', () => {
  it('removes icon symbols and junk lines, and reads ¥ as ₹', () => {
    const { text, removed } = cleanOcrText({ text: POSTER });
    expect(text).toContain('Lead Cloud Engineer (AWS / Azure)');
    expect(text).toContain('Up to ₹35—40 LPA 100% Remote');
    expect(text).toContain('Role Overview Key Responsibilities');
    expect(text).toContain('& Mandatory Technical skills | Preferred Certifications Additional Skills');
    expect(text).toContain('Migration & Support - Plan and execute large-scale migrations');
    expect(text).not.toMatch(/[©®£¥"]/);
    expect(text.split('\n')).toHaveLength(5);
    expect(removed).toBeGreaterThan(4);
  });

  it('drops words OCR was unsure of when word confidence is known', () => {
    const w = (text, confidence = 92) => ({ text, confidence });
    const data = { text: 'x', blocks: [{ paragraphs: [{ lines: [
      { words: [w('Ei', 31), w('Cloud'), w('Administration'), w('-'), w('IAM,'), w('monitoring'), w('ie', 55)] },
      { words: [w('d', 20), w('Plan'), w('and'), w('run'), w('migrations.')] },
    ] }] }] };
    expect(cleanOcrText(data).text).toBe('Cloud Administration - IAM, monitoring\nPlan and run migrations.');
  });

  it('keeps long words even when OCR is unsure (it often is about correct text)', () => {
    const data = { blocks: [{ paragraphs: [{ lines: [{ words: [{ text: '35-40', confidence: 0 }, { text: 'LPA', confidence: 0 }, { text: 'Remote', confidence: 95 }] }] }] }] };
    expect(cleanOcrText(data).text).toBe('35-40 LPA Remote');
  });

  it('reads two columns one after the other instead of mixing them', () => {
    let y = 100;
    const line = (...parts) => { y += 30; return { words: parts.flatMap(([x, words]) => words.split(' ').map((t, i) => ({ text: t, confidence: 95, bbox: { x0: x + i * 60, x1: x + i * 60 + 50, y0: y, y1: y + 22 } }))) }; };
    const data = { blocks: [{ paragraphs: [{ lines: [
      line([40, 'We are hiring now']),
      line([40, 'Role Overview'], [470, 'Key Responsibilities']),
      line([40, 'Lead cloud work'], [470, 'Manage AWS portals']),
      line([40, 'and cost savings'], [470, 'Handle migrations']),
      line([40, 'Apply at careers@example.com today please now for this role']),
    ] }] }] };
    expect(cleanOcrText(data).text).toBe([
      'We are hiring now',
      'Role Overview', 'Lead cloud work', 'and cost savings', '',
      'Key Responsibilities', 'Manage AWS portals', 'Handle migrations',
      'Apply at careers@example.com today please now for this role',
    ].join('\n'));
  });

  it('keeps the original when cleaning would leave almost nothing', () => {
    const raw = '© ® | Hiring ~~ ¶¶ ==== ||| ____';
    expect(cleanOcrText({ text: raw }).text).toBe(raw);
  });

  it('keeps ordinary posting text as it is', () => {
    const plain = 'Senior Backend Engineer at Acme\nLocation: Pune\nExperience: 3-5 years\nApply: hr@acme.com';
    expect(cleanOcrText({ text: plain }).text).toBe(plain);
  });
});
