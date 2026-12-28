import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// Email services tried in order: Zoho, then Brevo and Mailjet while under their daily limits;
// if one fails the next is tried. With one key, only that service is used.
const log = [];
const db = { brevoSent: 0, mailjetSent: 0, failCount: false };
vi.mock('@/lib/settings', () => ({ extraEmailsEnabled: vi.fn(async () => false) }));
vi.mock('@/lib/systemLog', () => ({ recordEmail: vi.fn(async (to, kind, status, note) => { log.push({ kind, status, note }); }) }));
vi.mock('@/lib/db', () => ({
  default: { emailLog: { count: vi.fn(async ({ where }) => { if (db.failCount) throw new Error('db down'); return where.reason === 'Sent via Brevo' ? db.brevoSent : where.reason === 'Sent via Mailjet' ? db.mailjetSent : 0; }) } },
}));

const email = await import('@/lib/email');
const KEYS = ['ZOHO_EMAIL_API_KEY', 'ZOHO_EMAIL_API_URL', 'BREVO_API_KEY', 'SMTP_PASS', 'SMTP_FROM', 'BREVO_DAILY_LIMIT', 'ZOHO_FROM', 'MAILJET_API_KEY', 'MAILJET_SECRET_KEY', 'MAILJET_FROM', 'MAILJET_DAILY_LIMIT'];
const saved = {};
const BREVO = 'https://api.brevo.com/v3/smtp/email';
const ZOHO = 'https://cpaas.zoho.com/v1.1/email';
const MAILJET = 'https://api.mailjet.com/v3.1/send';

describe('email services', () => {
  let calls;
  let failing;
  beforeEach(() => {
    for (const k of KEYS) { saved[k] = process.env[k]; delete process.env[k]; }
    process.env.SMTP_FROM = 'no-reply@buddylift.in';
    log.length = 0;
    db.brevoSent = 0;
    db.mailjetSent = 0;
    db.failCount = false;
    calls = [];
    failing = new Set();
    vi.stubGlobal('fetch', vi.fn(async (url, init) => {
      calls.push({ url, init });
      if (failing.has(url) && url === MAILJET) return new Response(JSON.stringify({ Messages: [{ Status: 'error', Errors: [{ ErrorCode: 'mj-0013', ErrorMessage: 'x' }] }] }), { status: 400 });
      if (failing.has(url)) return new Response(JSON.stringify({ message: 'quota exceeded', data: { error_code: 'TM_9999' } }), { status: 400 });
      if (url === MAILJET) return new Response(JSON.stringify({ Messages: [{ Status: 'success' }] }), { status: 200 });
      return new Response('{}', { status: 201 });
    }));
  });
  afterEach(() => {
    for (const k of KEYS) { if (saved[k] === undefined) delete process.env[k]; else process.env[k] = saved[k]; }
    vi.unstubAllGlobals();
  });
  const both = () => { process.env.ZOHO_EMAIL_API_KEY = 'zkey'; process.env.BREVO_API_KEY = 'bkey'; };
  const all = () => { both(); process.env.MAILJET_API_KEY = 'mkey'; process.env.MAILJET_SECRET_KEY = 'msecret'; };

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

  it('Mailjet alone: the documented request shape, its own sender', async () => {
    process.env.MAILJET_API_KEY = 'mkey';
    process.env.MAILJET_SECRET_KEY = 'msecret';
    process.env.MAILJET_FROM = 'hello@buddylift.in';
    expect(email.emailProviders()).toEqual(['mailjet']);
    expect(await email.sendOtpEmail('a@example.com', '123456')).toBe(true);
    const { url, init } = calls[0];
    expect(url).toBe(MAILJET);
    expect(init.headers.authorization).toBe(`Basic ${Buffer.from('mkey:msecret').toString('base64')}`);
    const msg = JSON.parse(init.body).Messages[0];
    expect(msg.From).toEqual({ Email: 'hello@buddylift.in', Name: 'BuddyLift Platform' });
    expect(msg.To).toEqual([{ Email: 'a@example.com' }]);
    expect(msg.HTMLPart).toContain('123456');
    expect(log[0].note).toBe('Sent via Mailjet');
  });

  it('Mailjet needs both its key and secret', () => {
    process.env.MAILJET_API_KEY = 'mkey';
    expect(email.emailProviders()).toEqual([]);
  });

  it('all three: Zoho, then Brevo under its limit, then Mailjet under its limit', async () => {
    all();
    expect(await email.providerOrder()).toEqual(['zoho', 'brevo', 'mailjet']);
    db.brevoSent = 290; // Brevo's quota used up: only tried last
    expect(await email.providerOrder()).toEqual(['zoho', 'mailjet', 'brevo']);
    db.mailjetSent = 190; // Mailjet's too: left out (it would deliver a day late)
    expect(await email.providerOrder()).toEqual(['zoho', 'brevo']);
    process.env.MAILJET_DAILY_LIMIT = '250';
    expect(await email.providerOrder()).toEqual(['zoho', 'mailjet', 'brevo']);
  });

  it('all three: if the chosen service fails the next one sends', async () => {
    all();
    failing.add(ZOHO);
    failing.add(BREVO);
    expect(await email.sendOtpEmail('a@example.com', '1')).toBe(true);
    expect(calls.map((c) => c.url)).toEqual([ZOHO, BREVO, MAILJET]);
    expect(log).toEqual([{ kind: 'Verification code', status: 'SENT', note: 'Sent via Mailjet' }]);
  });

  it('all three failing: error codes only, never the recipient, key or secret', async () => {
    all();
    failing.add(BREVO);
    failing.add(ZOHO);
    failing.add(MAILJET);
    await expect(email.sendOtpEmail('a@example.com', '1')).rejects.toThrow('Mailjet responded 400: mj-0013');
    expect(log).toHaveLength(1);
    expect(log[0].note).not.toMatch(/a@example\.com|zkey|bkey|mkey|msecret/);
  });
});
