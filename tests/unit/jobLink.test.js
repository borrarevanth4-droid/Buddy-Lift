import { describe, expect, it } from 'vitest';
import { safeJobUrl } from '@/utils/jobLink';
import { createJobSchema } from '@/lib/jobs';

describe('safeJobUrl (the job apply link)', () => {
  it('keeps real web links and adds https:// when missing', () => {
    expect(safeJobUrl('https://careers.acme.com/jobs/123')).toBe('https://careers.acme.com/jobs/123');
    expect(safeJobUrl('  careers.acme.co.in/apply?id=7 ')).toBe('https://careers.acme.co.in/apply?id=7');
    expect(safeJobUrl('http://jobs.zoho.com')).toBe('http://jobs.zoho.com/');
  });

  it('is empty for missing or broken links, so nothing wrong is ever opened', () => {
    for (const bad of [undefined, null, '', '   ', 'N/A', 'abc', 'https://abc', 'https://', 'www', 'careers .acme.com',
      'javascript:alert(1)', 'mailto:hr@acme.com', 'ftp://acme.com/x', 'https://user:pw@acme.com', '/feed', 'https://10.0.0.1/x']) {
      expect(safeJobUrl(bad), String(bad)).toBe('');
    }
  });
});

describe('posting a job', () => {
  const base = { title: 'QA Engineer', location: 'Pune', workType: 'REMOTE', referralType: 'INFORMATION_LEAD', jobDescription: 'Test the app end to end.' };

  it('accepts no link at all', () => {
    const r = createJobSchema.safeParse({ ...base, externalJobUrl: '' });
    expect(r.success, JSON.stringify(r.error?.issues)).toBe(true);
    expect(r.data.externalJobUrl).toBeNull();
  });

  it('refuses a link that leads nowhere', () => {
    expect(createJobSchema.safeParse({ ...base, externalJobUrl: 'https://abc' }).success).toBe(false);
    expect(createJobSchema.safeParse({ ...base, externalJobUrl: 'https://careers.acme.com/1' }).success).toBe(true);
  });
});
