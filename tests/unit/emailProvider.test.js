import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// Email services tried in order: Zoho, then Brevo (preferred while under its daily limit);
// if one fails the next is tried. With one key, only that service is used.
const log = [];
const db = { brevoSent: 0, failCount: false };
vi.mock('@/lib/settings', () => ({ extraEmailsEnabled: vi.fn(async () => false) }));
vi.mock('@/lib/systemLog', () => ({ recordEmail: vi.fn(async (to, kind, status, note) => { log.push({ kind, status, note }); }) }));
vi.mock('@/lib/db', () => ({
  default: { emailLog: { count: vi.fn(async ({ where }) => { if (db.failCount) throw new Error('db down'); return where.reason === 'Sent via Brevo' ? db.brevoSent : 0; }) } },
}));

const email = await import('@/lib/email');
const KEYS = ['ZOHO_EMAIL_API_KEY', 'ZOHO_EMAIL_API_URL', 'BREVO_API_KEY', 'SMTP_PASS', 'SMTP_FROM', 'BREVO_DAILY_LIMIT', 'ZOHO_FROM'];
const saved = {};
const BREVO = 'https://api.brevo.com/v3/smtp/email';
const ZOHO = 'https://cpaas.zoho.com/v1.1/email';

describe('email services', () => {
  let calls;
  let failing;
  beforeEach(() => {
    for (const k of KEYS) { saved[k] = process.env[k]; delete process.env[k]; }
    process.env.SMTP_FROM = 'no-reply@buddylift.in';
    log.length = 0;
    db.brevoSent = 0;
    db.failCount = false;
    calls = [];
    failing = new Set();
    vi.stubGlobal('fetch', vi.fn(async (url, init) => {
      calls.push({ url, init });
      if (failing.has(url)) return new Response(JSON.stringify({ message: 'quota exceeded', data: { error_code: 'TM_9999' } }), { status: 400 });
      return new Response('{}', { status: 201 });
    }));
  });
  afterEach(() => {
    for (const k of KEYS) { if (saved[k] === undefined) delete process.env[k]; else process.env[k] = saved[k]; }
    vi.unstubAllGlobals();
  });
  const both = () => { process.env.ZOHO_EMAIL_API_KEY = 'zkey'; process.env.BREVO_API_KEY = 'bkey'; };

  it('never sends to a .invalid placeholder address', async () => {
    process.env.BREVO_API_KEY = 'xkeysib-test';
    expect(await email.sendOtpEmail('u1a2b3c4d@test.invalid', '1')).toBe(false);
    expect(calls).toHaveLength(0);
    expect(log.at(-1)).toMatchObject({ status: 'SKIPPED' });
  });

  it('Zoho alone: the documented request shape', async () => {
    process.env.ZOHO_EMAIL_API_KEY = 'zkey';
    expect(email.emailProviders()).toEqual(['zoho']);
    expect(await email.sendOtpEmail('a@example.com', '123456')).toBe(true);
    const { url, init } = calls[0];
    expect(url).toBe(ZOHO);
    expect(init.headers.authorization).toBe('Zoho-enczapikey zkey');
    const body = JSON.parse(init.body);
    expect(body.from).toEqual({ address: 'no-reply@buddylift.in', name: 'BuddyLift Platform' });
    expect(body.to).toEqual([{ email_address: { address: 'a@example.com' } }]);
    expect(body.subject).toBe('Your BuddyLift Verification Code');
    expect(body.htmlbody).toContain('123456');
    expect(log).toEqual([{ kind: 'Verification code', status: 'SENT', note: 'Sent via Zoho' }]);
  });

  it('each service uses its own sender: ZOHO_FROM for Zoho, SMTP_FROM for Brevo', async () => {
    both();
    process.env.SMTP_FROM = 'sender@gmail.com';
    process.env.ZOHO_FROM = 'no-reply@buddylift.in';
    failing.add(ZOHO);
    await email.sendOtpEmail('a@example.com', '1');
    expect(JSON.parse(calls[0].init.body).from.address).toBe('no-reply@buddylift.in');
    expect(JSON.parse(calls[1].init.body).sender.email).toBe('sender@gmail.com');
  });

  it('accepts a key saved with its prefix, and only an https address', async () => {
    process.env.ZOHO_EMAIL_API_KEY = 'Zoho-enczapikey zkey';
    process.env.ZOHO_EMAIL_API_URL = 'https://cpaas.zoho.in/v1.1/email';
    await email.sendOtpEmail('a@example.com', '1');
    expect(calls[0].init.headers.authorization).toBe('Zoho-enczapikey zkey');
    expect(calls[0].url).toBe('https://cpaas.zoho.in/v1.1/email');
    process.env.ZOHO_EMAIL_API_URL = 'http://insecure.example/email';
    await email.sendOtpEmail('a@example.com', '1');
    expect(calls[1].url).toBe(ZOHO);
  });

  it('Brevo alone', async () => {
    process.env.BREVO_API_KEY = 'bkey';
    await email.sendOtpEmail('a@example.com', '1');
    expect(calls[0].url).toBe(BREVO);
    expect(calls[0].init.headers['api-key']).toBe('bkey');
    expect(log[0].note).toBe('Sent via Brevo');
  });

  it('both: Zoho first; Brevo only when Zoho fails, and Brevo past its limit is tried last', async () => {
    both();
    expect(await email.providerOrder()).toEqual(['zoho', 'brevo']);
    db.brevoSent = 290;
    expect(await email.providerOrder()).toEqual(['zoho', 'brevo']);
    db.failCount = true; // unreadable log still sends
    expect(await email.providerOrder()).toEqual(['zoho', 'brevo']);
  });

  it('both: if Zoho fails Brevo sends', async () => {
    both();
    failing.add(ZOHO);
    expect(await email.sendOtpEmail('a@example.com', '1')).toBe(true);
    expect(calls.map((c) => c.url)).toEqual([ZOHO, BREVO]);
    expect(log).toEqual([{ kind: 'Verification code', status: 'SENT', note: 'Sent via Brevo' }]);
  });

  it('all failing: one FAILED entry with error codes only, never the recipient or key', async () => {
    both();
    failing.add(BREVO);
    failing.add(ZOHO);
    await expect(email.sendOtpEmail('a@example.com', '1')).rejects.toThrow('Brevo responded 400');
    expect(log).toHaveLength(1);
    expect(log[0].status).toBe('FAILED');
    expect(log[0].note).toContain('Brevo responded 400');
    expect(log[0].note).toContain('Zoho responded 400: TM_9999');
    expect(log[0].note).not.toMatch(/a@example\.com|zkey|bkey/);
  });

  it('extra emails stay skipped while the switch is off', async () => {
    both();
    expect(await email.sendWelcomeEmail('a@example.com', 'A')).toBe(false);
    expect(calls).toHaveLength(0);
  });
});
