import { describe, expect, it } from 'vitest';
import { mergeSkills, parseExperienceRange, toList } from '@/lib/skills';
import { postMessagePage } from '@/lib/linkedin';
import { isValidPaymentSignature } from '@/lib/razorpay';
import { markdownBold } from '@/utils/markdownBold';
import { createHmac } from 'crypto';

describe('skills', () => {
  it('reads every stored format of a skill list', () => {
    expect(toList(['React', ' Go '])).toEqual(['React', 'Go']);
    expect(toList('["React","Node.js"]')).toEqual(['React', 'Node.js']);
    expect(toList('React, Java')).toEqual(['React', 'Java']);
    expect(toList(null)).toEqual([]);
    expect(toList('[broken')).toEqual([]);
  });

  it('merges skills without case-insensitive duplicates', () => {
    expect(mergeSkills(['React', 'java'], ['Java', 'Go', ' '])).toEqual(['React', 'java', 'Go']);
  });

  it('reads the first number of an experience range', () => {
    expect(parseExperienceRange('3-5 years')).toBe(3);
    expect(parseExperienceRange('Not specified')).toBe(0);
    expect(parseExperienceRange(null)).toBe(0);
  });

});

describe('security helpers', () => {
  it('escapes HTML before rendering **bold**', () => {
    expect(markdownBold('Use **React** <img src=x onerror=alert(1)>', 'b')).toBe(
      'Use <strong class="b">React</strong> &lt;img src=x onerror=alert(1)&gt;',
    );
  });

  it("LinkedIn popup data can't break out of its script tag and only posts to the app origin", () => {
    const page = postMessagePage({ error: '</script><script>alert(1)</script>' }, 'https://app.example.com');
    expect(page).not.toContain('</script><script>');
    expect(page).toContain(`${String.fromCharCode(92)}u003c/script>`);
    expect(page).toContain('"https://app.example.com")');
    expect(page).not.toContain("'*'");
  });

  it('accepts only the real Razorpay signature', () => {
    const good = createHmac('sha256', 'secret').update('order_1|pay_1').digest('hex');
    expect(isValidPaymentSignature('order_1', 'pay_1', good, 'secret')).toBe(true);
    expect(isValidPaymentSignature('order_1', 'pay_1', 'mock_signature', 'secret')).toBe(false);
    expect(isValidPaymentSignature('order_1', 'pay_2', good, 'secret')).toBe(false);
  });
});

describe('password rules', () => {
  it('accepts a strong password', async () => {
    const { passwordField } = await import('@/lib/validation');
    expect(passwordField.safeParse('Str0ng!pass').success).toBe(true);
  });

  it('names every missing rule', async () => {
    const { passwordField } = await import('@/lib/validation');
    const r = passwordField.safeParse('weakpass');
    expect(r.success).toBe(false);
    const msg = r.error.issues[0].message;
    expect(msg).toContain('an uppercase letter');
    expect(msg).toContain('a number');
    expect(msg).toContain('a special character');
    expect(msg).not.toContain('lowercase');
  });

  it('still rejects short passwords', async () => {
    const { missingPasswordRules } = await import('@/utils/passwordRules');
    expect(missingPasswordRules('Ab1!')).toEqual(['at least 8 characters']);
    expect(missingPasswordRules('Abcdef1!')).toEqual([]);
  });
});

describe('member import CSV', () => {
  it('reads a normal CSV, including quoted commas', async () => {
    const { rowsFromCsv } = await import('@/lib/csvImport');
    const r = rowsFromCsv('email,fullName,company\nA@X.com,"Lee, Gacy",Wayne\n');
    expect(r.users).toEqual([{ email: 'a@x.com', fullName: 'Lee, Gacy', currentCompany: 'Wayne', designation: null, location: null, phoneNumber: null }]);
  });

  it('handles Excel: BOM, semicolons, CRLF and friendly header names', async () => {
    const { rowsFromCsv } = await import('@/lib/csvImport');
    const r = rowsFromCsv('﻿Email;Full Name;Current Company;Job Title;City;Phone Number\r\nb@y.com;Bee;Acme;Dev;Pune;98765\r\n');
    expect(r.users[0]).toEqual({ email: 'b@y.com', fullName: 'Bee', currentCompany: 'Acme', designation: 'Dev', location: 'Pune', phoneNumber: '98765' });
  });

  it('explains missing email column and empty files', async () => {
    const { rowsFromCsv } = await import('@/lib/csvImport');
    expect(rowsFromCsv('name\nX').error).toMatch(/email/);
    expect(rowsFromCsv('email\n').error).toMatch(/empty/);
  });

  it('reports rows beyond the limit instead of dropping them silently', async () => {
    const { rowsFromCsv, MAX_ROWS } = await import('@/lib/csvImport');
    const lines = Array.from({ length: MAX_ROWS + 3 }, (_, i) => `u${i}@x.com`).join('\n');
    const r = rowsFromCsv(`email\n${lines}`);
    expect(r.users).toHaveLength(MAX_ROWS);
    expect(r.truncated).toBe(3);
  });
});
