import { beforeAll, describe, expect, it } from 'vitest';
import { api, freshIp, inviteCodeFrom, mailTo, otpFrom, pdfFile } from './helpers.js';

// End-to-end run against a real server and a freshly migrated database (see README.md "Tests").
// The server must run WITHOUT BREVO_API_KEY (emails go to .dev-mail/), WITHOUT CLOUDINARY_* (resumes
// in .uploads/) and WITHOUT RAZORPAY_* (mock orders),
// with an admin seeded from E2E_ADMIN_EMAIL / E2E_ADMIN_PASSWORD.

const ADMIN_EMAIL = process.env.E2E_ADMIN_EMAIL || 'admin@example.com';
const ADMIN_PASSWORD = process.env.E2E_ADMIN_PASSWORD || 'admin-password-123';
const run = Date.now();
const ASHA = `asha.${run}@example.com`;
const RAVI = `ravi.${run}@example.com`;
const CHARLIE = `charlie.${run}@example.com`;
const PASSWORD = 'Member-pass-123';

const s = {};

async function login(email, password = PASSWORD) {
  const res = await api('/api/auth/login', { method: 'POST', body: { email, password } });
  expect(res.status, res.text).toBe(200);
  return res.json.token;
}

/** Pays for a year of membership (development mock mode: no Razorpay keys). */
async function pay(token) {
  const order = await api('/api/payments/create-order', { method: 'POST', token, body: {} });
  expect(order.status, order.text).toBe(200);
  const ok = await api('/api/payments/verify', { method: 'POST', token, body: { razorpay_order_id: order.json.id } });
  expect(ok.status, ok.text).toBe(200);
  return ok.json;
}

/** register → email code → verify → admin approval → login → pay (unless { pay: false }) */
async function joinAs(email, fullName, extra = {}, { pay: shouldPay = true } = {}) {
  const since = Date.now();
  const reg = await api('/api/auth/register', { method: 'POST', body: { fullName, email, password: PASSWORD, ...extra } });
  expect(reg.status, reg.text).toBe(200);
  const otp = otpFrom(await mailTo(email, 'Verification Code', since));
  const verify = await api('/api/auth/verify-otp', { method: 'POST', body: { email, otp } });
  expect(verify.json).toMatchObject({ pendingApproval: true });
  const pending = await api('/api/admin/users/pending', { token: s.admin });
  const row = pending.json.find((u) => u.email === email);
  expect(row).toMatchObject({ emailVerified: true });
  const approve = await api(`/api/admin/users/${row.id}/approve`, { method: 'PATCH', token: s.admin, body: {} });
  expect(approve.json.message).toBe('User approved');
  const token = await login(email);
  if (shouldPay) await pay(token);
  return { id: row.id, token };
}

describe('BuddyLift v2 API', () => {
  beforeAll(async () => {
    const health = await api('/api/healthz');
    if (health.status !== 200) throw new Error(`Server not ready: ${health.status} ${health.text}`);
    s.admin = await login(ADMIN_EMAIL, ADMIN_PASSWORD);
  });

  describe('access control', () => {
    it('requires a session everywhere that holds member data', async () => {
      for (const path of ['/api/users/me', '/api/jobs', '/api/applications', '/api/applications/incoming', '/api/admin/metrics']) {
        const res = await api(path);
        expect(res.status, path).toBe(401);
        expect(res.json.message).toBe('Please log in to continue.');
      }
    });

    it('returns readable error messages (not just codes)', async () => {
      const res = await api('/api/auth/login', { method: 'POST', body: { email: 'nobody@example.com', password: 'whatever' } });
      expect(res.status).toBe(401);
      expect(res.json).toMatchObject({ code: 'INVALID_CREDENTIALS' });
      expect(res.json.message).toMatch(/^Invalid email or password./);
    });
  });

  describe('sign-up needs admin approval', () => {
    it('validates sign-up input', async () => {
      const weak = await api('/api/auth/register', { method: 'POST', body: { fullName: 'A', email: ASHA, password: 'short' } });
      expect(weak.status).toBe(400);
      // Names every rule the password breaks (lib/validation.js passwordField).
      expect(weak.json.message).toMatch(/^Password needs .*8 characters/);
      const badCode = await api('/api/auth/register', { method: 'POST', body: { fullName: 'A', email: ASHA, password: PASSWORD, inviteCode: 'NOPE1234' } });
      expect(badCode.status).toBe(400);
      expect(badCode.json.code).toBe('INVALID_INVITE_CODE');
    });

    it('keeps a verified sign-up out until an admin approves it', async () => {
      const since = Date.now();
      await api('/api/auth/register', { method: 'POST', body: { fullName: 'Asha Menon', email: ASHA, password: PASSWORD, currentCompany: 'Freshworks' } });
      const otp = otpFrom(await mailTo(ASHA, 'Verification Code', since));
      const verify = await api('/api/auth/verify-otp', { method: 'POST', body: { email: ASHA, otp } });
      expect(verify.json.message).toMatch(/waiting for admin approval/);

      const loginRes = await api('/api/auth/login', { method: 'POST', body: { email: ASHA, password: PASSWORD } });
      expect(loginRes.status).toBe(403);
      expect(loginRes.json.code).toBe('ACCOUNT_PENDING');

      const since2 = Date.now();
      const forgot = await api('/api/auth/forgot-password', { method: 'POST', body: { email: ASHA } });
      expect(forgot.status).toBe(200);
      expect(await mailTo(ASHA, 'Password Reset', since2)).toBeNull();

      // Same answer as a new sign-up (no "already registered" leak), and the account is untouched.
      const fresh = await api('/api/auth/register', { method: 'POST', body: { fullName: 'Y', email: `fresh.${run}@example.com`, password: 'Other-pass-123' } });
      const again = await api('/api/auth/register', { method: 'POST', body: { fullName: 'X', email: ASHA, password: 'Other-pass-123' } });
      expect(again.status).toBe(200);
      expect(again.json).toEqual(fresh.json);

      const pending = await api('/api/admin/users/pending', { token: s.admin });
      const row = pending.json.find((u) => u.email === ASHA);
      expect(row).toMatchObject({ emailVerified: true, invitedByName: 'Direct' });
      expect((await api(`/api/admin/users/${row.id}/approve`, { method: 'PATCH', token: s.admin, body: {} })).json.message).toBe('User approved');
      s.asha = await login(ASHA);
      s.ashaId = row.id;

      // Approved but not paid: signed in, yet only the session and the payment routes answer.
      const me = await api('/api/users/me', { token: s.asha });
      expect(me.json).toMatchObject({ membershipActive: false, canRenew: true });
      for (const path of ['/api/jobs', '/api/applications/outgoing', '/api/users/profile']) {
        const res = await api(path, { token: s.asha });
        expect(res.status, path).toBe(402);
        expect(res.json.code).toBe('MEMBERSHIP_REQUIRED');
      }
      await pay(s.asha);
      expect((await api('/api/users/me', { token: s.asha })).json.membershipActive).toBe(true);
      expect((await api('/api/jobs', { token: s.asha })).status).toBe(200);
    });

    it('tells a rejected sign-up it was not accepted, only with the right password', async () => {
      const email = `rejected.${run}@example.com`;
      const since = Date.now();
      await api('/api/auth/register', { method: 'POST', body: { fullName: 'Rita Rejected', email, password: PASSWORD } });
      const otp = otpFrom(await mailTo(email, 'Verification Code', since));
      await api('/api/auth/verify-otp', { method: 'POST', body: { email, otp } });

      const pendingLogin = await api('/api/auth/login', { method: 'POST', body: { email, password: PASSWORD } });
      expect(pendingLogin.status).toBe(403);
      expect(pendingLogin.json.code).toBe('ACCOUNT_PENDING');

      const row = (await api('/api/admin/users/pending', { token: s.admin })).json.find((u) => u.email === email);
      const since2 = Date.now();
      const reject = await api(`/api/admin/users/${row.id}/reject`, { method: 'DELETE', token: s.admin });
      expect(reject.status, reject.text).toBe(200);
      expect(await mailTo(email, 'Update Regarding', since2)).not.toBeNull();
      expect((await api('/api/admin/users/pending', { token: s.admin })).json.some((u) => u.email === email)).toBe(false);

      const rejected = await api('/api/auth/login', { method: 'POST', body: { email, password: PASSWORD } });
      expect(rejected.status).toBe(403);
      expect(rejected.json.code).toBe('ACCOUNT_REJECTED');
      expect(rejected.json.message).toMatch(/not accepted/);
      // A wrong password gets the usual answer: the status is never shown to someone else.
      const wrong = await api('/api/auth/login', { method: 'POST', body: { email, password: 'Wrong-pass-123' } });
      expect(wrong.status).toBe(401);
      expect(wrong.json.code).toBe('INVALID_CREDENTIALS');

      // Signing up again looks the same as always, sends no new code and doesn't lift the rejection.
      const since3 = Date.now();
      const again = await api('/api/auth/register', { method: 'POST', body: { fullName: 'Rita', email, password: 'Other-pass-123' } });
      expect(again.status).toBe(200);
      expect(await mailTo(email, 'Verification Code', since3)).toBeNull();
      expect((await api('/api/auth/login', { method: 'POST', body: { email, password: PASSWORD } })).json.code).toBe('ACCOUNT_REJECTED');

      // An admin can still change their mind: the request is listed under Rejected, then approved.
      const listed = (await api('/api/admin/users/pending?status=rejected', { token: s.admin })).json.find((u) => u.email === email);
      expect(listed?.id).toBe(row.id);
      expect(listed.rejectedAt).toBeTruthy();
      expect(listed).not.toHaveProperty('passwordHash');
      expect((await api('/api/admin/users/pending?status=rejected', { token: s.asha })).status).toBe(403);
      expect((await api(`/api/admin/users/${row.id}/approve`, { method: 'PATCH', token: s.admin, body: {} })).json.message).toBe('User approved');
      expect((await api('/api/auth/login', { method: 'POST', body: { email, password: PASSWORD } })).status).toBe(200);
      expect((await api('/api/admin/users/pending?status=rejected', { token: s.admin })).json.some((u) => u.email === email)).toBe(false);
    });

    it('invalidates an email code after 5 wrong guesses', async () => {
      const since = Date.now();
      await api('/api/auth/register', { method: 'POST', body: { fullName: 'Charlie', email: CHARLIE, password: PASSWORD } });
      const otp = otpFrom(await mailTo(CHARLIE, 'Verification Code', since));
      const wrong = otp === '000000' ? '111111' : '000000';
      for (let i = 0; i < 5; i++) {
        expect((await api('/api/auth/verify-otp', { method: 'POST', body: { email: CHARLIE, otp: wrong } })).status).toBe(400);
      }
      expect((await api('/api/auth/verify-otp', { method: 'POST', body: { email: CHARLIE, otp } })).status).toBe(400);
    });

    it('rate-limits repeated logins for one email', async () => {
      const statuses = [];
      for (let i = 0; i < 11; i++) {
        statuses.push((await api('/api/auth/login', { method: 'POST', body: { email: `ratelimit.${run}@example.com`, password: 'wrong-pass' } })).status);
      }
      expect(statuses.slice(0, 10).every((st) => st === 401)).toBe(true);
      expect(statuses[10]).toBe(429);
    });

    it('sets an httpOnly session cookie that works on its own, and logout clears it', async () => {
      const res = await api('/api/auth/login', { method: 'POST', body: { email: ASHA, password: PASSWORD } });
      const cookie = res.headers.get('set-cookie') || '';
      expect(cookie).toMatch(/token=/);
      expect(cookie.toLowerCase()).toContain('httponly');
      const session = cookie.split(';')[0];
      expect((await api('/api/users/me', { cookie: session })).json.email).toBe(ASHA);
      const out = await api('/api/auth/logout', { method: 'POST', cookie: session });
      expect(out.headers.get('set-cookie')).toMatch(/token=;|Max-Age=0/i);
      // Logout revokes every session on the server, so copies of the old token stop working too.
      expect((await api('/api/users/me', { cookie: session })).status).toBe(401);
      expect((await api('/api/users/me', { token: s.asha })).status).toBe(401);
      s.asha = await login(ASHA);
    });
  });

  describe('invitations', () => {
    it("emails a member's invite with a code locked to the invitee's address", async () => {
      const since = Date.now();
      const res = await api('/api/users/invite-buddy', { method: 'POST', token: s.asha, body: { email: RAVI } });
      expect(res.json.message).toBe(`Invitation sent to ${RAVI}.`);
      const mail = await mailTo(RAVI, 'Invited You', since);
      s.raviCode = inviteCodeFrom(mail);
      expect(mail).toContain(`/login?email=${encodeURIComponent(RAVI)}&code=`);

      const stolen = await api('/api/auth/register', { method: 'POST', body: { fullName: 'X', email: `thief.${run}@example.com`, password: PASSWORD, inviteCode: s.raviCode } });
      expect(stolen.status).toBe(400);

      const ravi = await joinAs(RAVI, 'Ravi Kumar', { inviteCode: s.raviCode });
      s.ravi = ravi.token;
      s.raviId = ravi.id;
      const members = await api('/api/admin/users/subscriptions', { token: s.admin });
      expect(members.json.find((u) => u.email === RAVI)).toBeTruthy();
    });

    it('shows admins how each member joined and who invited them', async () => {
      const ashaCode = (await api('/api/users/me', { token: s.asha })).json.invitationCode;
      expect(ashaCode).toBeTruthy();
      const linked = `linked.${run}@example.com`;
      await joinAs(linked, 'Lina Linked', { inviteCode: ashaCode, viaLink: true });

      const members = (await api('/api/admin/users/subscriptions', { token: s.admin })).json;
      const by = (email) => members.find((u) => u.email === email).joinMethod;
      expect(by(ASHA)).toEqual({ type: 'SIGN_UP', label: 'Signed up · approved by admin', invitedByName: null });
      expect(by(RAVI)).toEqual({ type: 'EMAIL_INVITE', label: 'Email invite from Asha Menon', invitedByName: 'Asha Menon' });
      expect(by(linked)).toEqual({ type: 'INVITE_LINK', label: 'Invite link from Asha Menon', invitedByName: 'Asha Menon' });
      // Only the label and the inviter's name: no codes or ids.
      expect(members.find((u) => u.email === linked)).not.toHaveProperty('invitedByCode');
    });
  });

  describe('profile', () => {
    it('requires a valid mobile number to onboard', async () => {
      for (const phoneNumber of [undefined, '   ', '12345', 'call me']) {
        const form = new FormData();
        for (const [k, v] of Object.entries({ firstName: 'Asha', lastName: 'Menon', company: 'Freshworks', designation: 'Frontend Engineer', location: 'Chennai' })) form.set(k, v);
        if (phoneNumber !== undefined) form.set('phoneNumber', phoneNumber);
        const res = await api('/api/users/onboard', { method: 'POST', token: s.asha, form });
        expect(res.status, `${phoneNumber}: ${res.text}`).toBe(400);
        expect(res.json.message).toMatch(/mobile number/i);
      }
    });

    it('onboards with a resume: stored privately, parsed, skills extracted', async () => {
      const form = new FormData();
      for (const [k, v] of Object.entries({ firstName: 'Asha', lastName: 'Menon', phoneNumber: '+910000000001', company: 'Freshworks', designation: 'Frontend Engineer', location: 'Chennai', linkedinUrl: '' })) form.set(k, v);
      form.set('resume', pdfFile('Frontend developer: React, TypeScript, Docker'));
      const res = await api('/api/users/onboard', { method: 'POST', token: s.asha, form });
      expect(res.status, res.text).toBe(200);
      expect(res.json).toMatchObject({ fullName: 'Asha Menon', resumeParsed: true, resumeFileUrl: 'resume.pdf', role: 'USER' });
      expect(res.json.skills).toEqual(expect.arrayContaining(['React', 'TypeScript', 'Docker']));
      expect(res.json).not.toHaveProperty('passwordHash');
      expect(res.json).not.toHaveProperty('resumeFileKey');
    });

    it('rejects non-PDF resumes', async () => {
      const form = new FormData();
      form.set('resume', new File(['hello'], 'resume.pdf', { type: 'application/pdf' }));
      const res = await api('/api/users/resume', { method: 'POST', token: s.ravi, form });
      expect(res.status).toBe(400);
      expect(res.json.code).toBe('NOT_A_PDF');
    });

    it('protects unique phone numbers', async () => {
      const taken = await api('/api/users/check-availability?phoneNumber=%2B910000000001', { token: s.ravi });
      expect(taken.status).toBe(409);
      expect(taken.json.message).toBe('This mobile number is already registered.');
      const own = await api('/api/users/check-availability?phoneNumber=%2B910000000001', { token: s.asha });
      expect(own.json).toMatchObject({ available: true });
      const put = await api('/api/users/profile', { method: 'PUT', token: s.ravi, body: { phoneNumber: '+910000000001' } });
      expect(put.status).toBe(409);
      // Required once the profile is complete: it can't be removed.
      const cleared = await api('/api/users/profile', { method: 'PUT', token: s.asha, body: { phoneNumber: '' } });
      expect(cleared.status).toBe(400);
      expect(cleared.json.message).toBe('Mobile number is required.');
    });

    it('updates the profile and accepts skills as a JSON string', async () => {
      const res = await api('/api/users/profile', { method: 'PUT', token: s.ravi, body: { designation: 'Backend Engineer', currentCompany: 'Razorpay', skills: '["Java","Spring Boot"]' } });
      expect(res.json).toMatchObject({ designation: 'Backend Engineer', skills: ['Java', 'Spring Boot'] });
      const bad = await api('/api/users/profile', { method: 'PUT', token: s.ravi, body: { linkedinUrl: 'javascript:alert(1)' } });
      expect(bad.status).toBe(400);
    });

    it('keeps past skills apart from current ones, also across a new resume', async () => {
      const before = (await api('/api/users/me', { token: s.asha })).json;

      // A skill is current or past, never both: current wins.
      const put = await api('/api/users/profile', { method: 'PUT', token: s.asha, body: { skills: ['React', 'TypeScript'], pastSkills: ['Docker', 'react'] } });
      expect(put.status, put.text).toBe(200);
      expect(put.json).toMatchObject({ skills: ['React', 'TypeScript'], pastSkills: ['Docker'] });

      // Saving only current skills keeps the past list, minus anything made current again.
      const back = await api('/api/users/profile', { method: 'PUT', token: s.asha, body: { skills: ['React', 'TypeScript', 'Docker'] } });
      expect(back.json.pastSkills).toEqual([]);
      await api('/api/users/profile', { method: 'PUT', token: s.asha, body: { skills: ['React', 'TypeScript'], pastSkills: ['Docker'] } });

      // A new resume that mentions a past skill doesn't bring it back as current.
      const form = new FormData();
      form.set('resume', pdfFile('Engineer: React, Docker, Kubernetes'));
      const upload = await api('/api/users/resume', { method: 'POST', token: s.asha, form });
      expect(upload.status, upload.text).toBe(200);
      const me = (await api('/api/users/me', { token: s.asha })).json;
      expect(me.skills).toEqual(expect.arrayContaining(['React', 'TypeScript', 'Kubernetes']));
      expect(me.skills).not.toContain('Docker');
      expect(me.pastSkills).toEqual(['Docker']);

      await api('/api/users/profile', { method: 'PUT', token: s.asha, body: { skills: before.skills, pastSkills: [] } });
    });
  });

  describe('jobs', () => {
    it('enforces referral rules and keeps only the company the poster typed', async () => {
      const noJd = await api('/api/jobs', { method: 'POST', token: s.asha, body: { title: 'Engineer', referralType: 'DIRECT_VOUCHER' } });
      expect(noJd.json.code).toBe('MISSING_JOB_DESCRIPTION');
      const noUrl = await api('/api/jobs', { method: 'POST', token: s.asha, body: { title: 'Engineer', referralType: 'PORTAL_SUBMISSION' } });
      expect(noUrl.json.code).toBe('MISSING_EXTERNAL_URL');
      const jsUrl = await api('/api/jobs', { method: 'POST', token: s.asha, body: { title: 'E', referralType: 'INFORMATION_LEAD', companyName: 'X', externalJobUrl: 'javascript:alert(1)' } });
      expect(jsUrl.status).toBe(400);

      const res = await api('/api/jobs', {
        method: 'POST',
        token: s.asha,
        body: { title: 'React Developer', companyName: 'Freshworks', workType: 'hybrid', referralType: 'DIRECT_VOUCHER', experienceRange: '1-3 years', jobDescription: 'We need React and TypeScript; AWS is a plus. <img src=x onerror=alert(1)>' },
      });
      expect(res.status, res.text).toBe(201);
      // Skills read from the description (rules; e2e runs with AI off): "AWS is a plus" makes AWS nice-to-have.
      expect(res.json).toMatchObject({ companyName: 'Freshworks', workType: 'HYBRID', skillsRequired: ['React', 'TypeScript'], tags: ['React', 'TypeScript', 'AWS'] });
      expect(Object.keys(res.json.postedBy).sort()).toEqual(['avatarUrl', 'currentCompany', 'designation', 'fullName', 'id', 'linkedinUrl']);
      s.reactJob = res.json.id;

      const portal = await api('/api/jobs', {
        method: 'POST',
        token: s.asha,
        body: { title: 'Platform Engineer', referralType: 'PORTAL_SUBMISSION', externalJobUrl: 'https://example.com/jobs/1', jobDescription: 'Kubernetes and Go' },
      });
      expect(portal.status).toBe(201);
      s.portalJob = portal.json.id;
    });

    it('scores the feed per member and hides own posts', async () => {
      // Ravi (Java, Spring Boot) shares no skill with the React job: "For you" leaves it out,
      // "All jobs" shows it with a score.
      const mine = await api('/api/jobs', { token: s.ravi });
      expect(mine.json.map((j) => j.id)).not.toContain(s.reactJob);
      const feed = await api('/api/jobs?view=all', { token: s.ravi });
      const job = feed.json.find((j) => j.id === s.reactJob);
      expect(job.matchScore).toBeGreaterThanOrEqual(0);
      expect(job.matchInsight).toMatchObject({ label: expect.any(String), breakdown: expect.any(Object), strongSkills: expect.any(Array) });
      expect(job.matchInsight).not.toHaveProperty('summary');
      expect(job.postedBy).not.toHaveProperty('email');

      // A lead that names no skills: left out of "For you", and unscored (not 0%) in "All jobs".
      const lead = await api('/api/jobs', { method: 'POST', token: s.asha, body: { title: 'Multiple openings at Freshworks', referralType: 'INFORMATION_LEAD', companyName: 'Freshworks', externalJobUrl: 'https://example.com/careers' } });
      expect(lead.status, lead.text).toBe(201);
      expect(lead.json.tags).toEqual([]);
      const forYou = await api('/api/jobs', { token: s.ravi });
      expect(forYou.headers.get('x-feed-view')).toBe('for-you');
      expect(forYou.json.map((j) => j.id)).not.toContain(lead.json.id);
      const all = await api('/api/jobs?view=all', { token: s.ravi });
      expect(all.headers.get('x-feed-view')).toBe('all');
      const unscored = all.json.find((j) => j.id === lead.json.id);
      expect(unscored.matchScore).toBeNull();
      expect(unscored.matchInsight).toMatchObject({ label: 'No skills listed', noScoreReason: 'job' });
      expect((await api(`/api/jobs/${lead.json.id}`, { method: 'DELETE', token: s.asha })).status).toBe(200);

      const own = await api('/api/jobs', { token: s.asha });
      expect(own.json.map((j) => j.id)).not.toContain(s.reactJob);
    });

    it('needs sign-in for a single job and leaks no applications', async () => {
      expect((await api(`/api/jobs/${s.reactJob}`)).status).toBe(401);
      const res = await api(`/api/jobs/${s.reactJob}`, { token: s.ravi });
      expect(res.json.data).not.toHaveProperty('applications');
    });

    it('warns about duplicates posted by anyone and parses pasted postings', async () => {
      const dup = await api('/api/jobs/check-duplicate?company=freshworks&title=React%20Developer%20II', { token: s.ravi });
      expect(dup.json).toMatchObject({ duplicate: true, postedBy: 'Asha Menon', daysAgo: 0 });
      const parsed = await api('/api/jobs/parse-jd', { method: 'POST', token: s.ravi, body: { rawText: 'Hiring Python and SQL engineers' } });
      expect(parsed.json.skills).toEqual(['Python', 'SQL']);
      // Text read from a photo of a posting (AI off in e2e): fields come from plain rules.
      const photo = await api('/api/jobs/parse-jd', { method: 'POST', token: s.ravi, body: {
        rawText: "We're hiring!\nBackend Engineer at Zeta\nLocation: Bengaluru\nExperience: 3-5 years\nCTC: 18-25 LPA\nRequirements:\n- Java, Spring Boot\nNice to have: Kafka",
      } });
      expect(photo.status, photo.text).toBe(200);
      expect(photo.json).toEqual({
        title: 'Backend Engineer', company: 'Zeta', location: 'Bengaluru', experienceRange: '3-5 years',
        salaryRange: '18-25 LPA', skills: ['Java', 'Spring Boot', 'Kafka'],
      });
    });

    it('lets only the owner edit; legacy referral names are accepted', async () => {
      expect((await api(`/api/jobs/${s.reactJob}`, { method: 'PUT', token: s.ravi, body: { title: 'Hacked' } })).status).toBe(403);
      const ok = await api(`/api/jobs/${s.reactJob}`, { method: 'PUT', token: s.asha, body: { workType: 'remote', referralType: 'INTERNAL' } });
      expect(ok.json).toMatchObject({ workType: 'REMOTE', referralType: 'DIRECT_VOUCHER' });
    });
  });

  describe('applications and privacy', () => {
    it('applies with a resume and scores it', async () => {
      const form = new FormData();
      form.set('jobId', s.reactJob);
      form.set('resume', pdfFile('React and TypeScript developer'));
      const res = await api('/api/applications', { method: 'POST', token: s.ravi, form });
      expect(res.status, res.text).toBe(201);
      expect(res.json.data).toMatchObject({ status: 'APPLIED', hasResume: true, aiMatchPercentage: expect.any(Number) });
      s.app = res.json.data.id;
      expect((await api('/api/applications', { method: 'POST', token: s.ravi, form })).status).toBe(409);

      const ownForm = new FormData();
      ownForm.set('jobId', s.reactJob);
      ownForm.set('resume', pdfFile('x'));
      expect((await api('/api/applications', { method: 'POST', token: s.asha, form: ownForm })).status).toBe(400);
    });

    it("never lists other members' applications", async () => {
      const charlie = await joinAs(`c2.${run}@example.com`, 'Charlie Two');
      s.charlie = charlie.token;
      const all = await api('/api/applications', { token: s.charlie });
      expect(all.json.data).toEqual([]);
      const incoming = await api('/api/applications?type=incoming', { token: s.asha });
      expect(incoming.json.data.map((a) => a.id)).toContain(s.app);
    });

    it('shows each side the right view', async () => {
      const outgoing = await api('/api/applications/outgoing', { token: s.ravi });
      expect(outgoing.json.find((a) => a.id === s.app)).toMatchObject({ company: 'Freshworks', referrerName: 'Asha Menon', currentStep: 0 });
      const incoming = await api('/api/applications/incoming', { token: s.asha });
      expect(incoming.json.find((a) => a.id === s.app).applicant).toMatchObject({ name: 'Ravi Kumar', email: RAVI });
    });

    it('streams the resume only to the applicant and the referrer', async () => {
      const referrer = await api(`/api/applications/${s.app}/resume`, { token: s.asha });
      expect(referrer.status).toBe(200);
      expect(referrer.headers.get('content-type')).toBe('application/pdf');
      expect(referrer.text.startsWith('%PDF')).toBe(true);
      expect((await api(`/api/applications/${s.app}/resume`, { token: s.ravi })).status).toBe(200);
      expect((await api(`/api/applications/${s.app}/resume`, { token: s.charlie })).status).toBe(404);
    });

    it("doesn't let the applicant edit their own score", async () => {
      const res = await api(`/api/applications/${s.app}`, { method: 'PUT', token: s.ravi, body: { aiMatchPercentage: 100, status: 'SELECTED' } });
      expect(res.status).toBe(403);
    });

    it('only lets the referrer respond, lets them change their answer, and emails on forwarding', async () => {
      const path = `/api/applications/${s.app}/status`;
      expect((await api(path, { method: 'PATCH', token: s.ravi, body: { status: 'SELECTED' } })).status).toBe(403);
      expect((await api(path, { method: 'PATCH', token: s.asha, body: { status: 'JOB_ACHIEVED' } })).status).toBe(400);
      const since = Date.now();
      expect((await api(path, { method: 'PATCH', token: s.asha, body: { status: 'SELECTED' } })).json.message).toBe('Status updated');
      expect(await mailTo(RAVI, 'Forwarded to HR', since)).not.toBeNull();
      // Same answer again: nothing to change.
      expect((await api(path, { method: 'PATCH', token: s.asha, body: { status: 'SELECTED' } })).status).toBe(400);
      // The referrer can change their mind (the applicant still can't).
      expect((await api(path, { method: 'PATCH', token: s.ravi, body: { status: 'REJECTED' } })).status).toBe(403);
      expect((await api(path, { method: 'PATCH', token: s.asha, body: { status: 'REJECTED' } })).status).toBe(200);
      expect((await api(path, { method: 'PATCH', token: s.asha, body: { status: 'RESUME_SHORTLISTED' } })).status).toBe(200);
      expect((await api(path, { method: 'PATCH', token: s.asha, body: { status: 'APPLIED' } })).status).toBe(400);
      expect((await api(path, { method: 'PATCH', token: s.asha, body: { status: 'SELECTED' } })).status).toBe(200);
    });

    it('records external clicks and applicant outcomes', async () => {
      const click = await api('/api/applications/external-apply', { method: 'POST', token: s.ravi, body: { jobId: s.portalJob } });
      expect(click.json.data.status).toBe('CLICKED_APPLY');
      await api('/api/applications/external-apply', { method: 'POST', token: s.ravi, body: { jobId: s.portalJob } });
      const mine = await api('/api/jobs/mine', { token: s.asha });
      expect(mine.json.find((j) => j.id === s.portalJob).applyClickCount).toBe(1);

      const outcomePath = `/api/applications/${click.json.data.id}/outcome`;
      expect((await api(outcomePath, { method: 'PATCH', token: s.asha, body: { outcome: 'YES' } })).status).toBe(403);
      const since = Date.now();
      expect((await api(outcomePath, { method: 'PATCH', token: s.ravi, body: { outcome: 'yes' } })).json.data.status).toBe('JOB_ACHIEVED');
      expect(await mailTo(RAVI, 'Congratulations', since)).not.toBeNull();
    });

    it('shows the poster who applied, and flags an expired link for review', async () => {
      const mineJob = async () => (await api('/api/jobs/mine', { token: s.asha })).json.find((j) => j.id === s.portalJob);
      const before = await mineJob();
      expect(before.applicants).toEqual([expect.objectContaining({ name: 'Ravi Kumar', status: 'JOB_ACHIEVED' })]);
      expect(Object.keys(before.applicants[0]).sort()).toEqual(['appliedAt', 'name', 'status']);
      expect(before).toMatchObject({ needsReview: false, linkReportCount: 0 });

      const reportPath = `/api/jobs/${s.portalJob}/report-link`;
      expect((await api(reportPath, { method: 'POST', token: s.asha })).json.code).toBe('OWN_JOB');
      expect((await api(reportPath, { method: 'POST', token: s.ravi })).status).toBe(200);
      expect((await api(reportPath, { method: 'POST', token: s.ravi })).status).toBe(200); // counted once
      expect(await mineJob()).toMatchObject({ needsReview: true, linkReportCount: 1 });
      expect((await api(`/api/jobs/${s.reactJob}/report-link`, { method: 'POST', token: s.ravi })).json.code).toBe('NO_EXTERNAL_LINK');

      // Only the poster can mark it reviewed.
      expect((await api(reportPath, { method: 'DELETE', token: s.ravi })).status).toBe(403);
      expect((await api(reportPath, { method: 'DELETE', token: s.asha })).status).toBe(200);
      expect(await mineJob()).toMatchObject({ needsReview: false, linkReportCount: 0 });

      // A new link also clears the review.
      await api(reportPath, { method: 'POST', token: s.ravi });
      expect((await mineJob()).needsReview).toBe(true);
      const edit = await api(`/api/jobs/${s.portalJob}`, { method: 'PUT', token: s.asha, body: { externalJobUrl: 'https://example.com/jobs/2' } });
      expect(edit.status, edit.text).toBe(200);
      expect((await mineJob()).needsReview).toBe(false);
    });

    it('closing a job keeps applications intact', async () => {
      expect((await api(`/api/jobs/${s.portalJob}`, { method: 'DELETE', token: s.asha })).json.message).toBe('Job closed successfully');
      const outgoing = await api('/api/applications/outgoing', { token: s.ravi });
      expect(outgoing.json.some((a) => a.jobId === s.portalJob)).toBe(true);
    });
  });

  describe('payments (development mock mode)', () => {
    it('charges the server price and grants membership only for a real order, once', async () => {
      const payer = await joinAs(`payer.${run}@example.com`, 'Pia Payer', {}, { pay: false });
      const order = await api('/api/payments/create-order', { method: 'POST', token: payer.token, body: { amount: 1 } });
      expect(order.json).toMatchObject({ amount: 350000, currency: 'INR', mock: true });
      // A second click reuses the unpaid order instead of creating another.
      expect((await api('/api/payments/create-order', { method: 'POST', token: payer.token, body: {} })).json.id).toBe(order.json.id);

      const forged = await api('/api/payments/verify', { method: 'POST', token: payer.token, body: { razorpay_order_id: 'order_fake', razorpay_payment_id: 'pay_1', razorpay_signature: 'mock_signature' } });
      expect(forged.status).toBe(400);
      const stolen = await api('/api/payments/verify', { method: 'POST', token: s.asha, body: { razorpay_order_id: order.json.id } });
      expect(stolen.status).toBe(400);
      expect((await api('/api/users/me', { token: payer.token })).json.membershipActive).toBe(false);

      const ok = await api('/api/payments/verify', { method: 'POST', token: payer.token, body: { razorpay_order_id: order.json.id } });
      expect(ok.status).toBe(200);
      const me = await api('/api/users/me', { token: payer.token });
      expect(me.json).toMatchObject({ isEliteMember: true, membershipActive: true, canRenew: false });
      const again = await api('/api/payments/verify', { method: 'POST', token: payer.token, body: { razorpay_order_id: order.json.id } });
      expect(again.json.membershipExpiry).toBe(me.json.membershipExpiry);

      // No second year paid by accident, and admins never pay.
      const early = await api('/api/payments/create-order', { method: 'POST', token: payer.token, body: {} });
      expect(early.status).toBe(409);
      expect(early.json.code).toBe('ALREADY_ACTIVE');
      expect((await api('/api/payments/create-order', { method: 'POST', token: s.admin, body: {} })).status).toBe(400);
      const status = await api('/api/payments/status', { token: payer.token });
      expect(status.json).toMatchObject({ active: true, canRenew: false, priceInr: 3500 });
    });

    it('applies admin discount codes with all their limits, on the server price', async () => {
      const create = (body) => api('/api/admin/discount-codes', { method: 'POST', token: s.admin, body });
      const tag = String(run).slice(-6);
      expect((await api('/api/admin/discount-codes', { method: 'POST', token: s.asha, body: { code: 'NOPE1', type: 'PERCENT', value: 10 } })).status).toBe(403);
      expect((await create({ code: `BAD${tag}`, type: 'PERCENT', value: 150 })).status).toBe(400);
      expect((await create({ code: 'x y', type: 'PERCENT', value: 10 })).status).toBe(400);

      const pct = await create({ code: `off20-${tag}`, type: 'PERCENT', value: 20, maxUses: 1 });
      expect(pct.status, pct.text).toBe(201);
      expect(pct.json.code.code).toBe(`OFF20-${tag}`);
      expect((await create({ code: `OFF20-${tag}`, type: 'FIXED', value: 100 })).status).toBe(409);
      const personal = await create({ code: `ONLY-${tag}`, type: 'FIXED', value: 500, allowedEmails: [`coder.${run}@example.com`] });
      const free = await create({ code: `FREE-${tag}`, type: 'PERCENT', value: 100 });

      const coder = await joinAs(`coder.${run}@example.com`, 'Cody Coder', {}, { pay: false });
      const other = await joinAs(`other.${run}@example.com`, 'Olly Other', {}, { pay: false });
      // Someone else's personal code looks like a code that doesn't exist.
      const notMine = await api('/api/payments/quote', { method: 'POST', token: other.token, body: { code: `ONLY-${tag}` } });
      const unknown = await api('/api/payments/quote', { method: 'POST', token: other.token, body: { code: 'NO-SUCH-CODE' } });
      expect(notMine.status).toBe(400);
      expect(notMine.json.message).toBe(unknown.json.message);

      const quote = await api('/api/payments/quote', { method: 'POST', token: coder.token, body: { code: `off20-${tag}` } });
      expect(quote.json).toMatchObject({ listInr: 3500, discountInr: 700, payInr: 2800, free: false });
      const order = await api('/api/payments/create-order', { method: 'POST', token: coder.token, body: { code: `OFF20-${tag}`, amount: 1 } });
      expect(order.json).toMatchObject({ amount: 280000, listAmount: 350000, discount: 70000 });
      expect((await api('/api/payments/verify', { method: 'POST', token: coder.token, body: { razorpay_order_id: order.json.id } })).status).toBe(200);

      // maxUses 1: used up now.
      const usedUp = await api('/api/payments/quote', { method: 'POST', token: other.token, body: { code: `OFF20-${tag}` } });
      expect(usedUp.json.message).toMatch(/fully used/);

      // Paused codes stop working; resumed ones work again.
      expect((await api(`/api/admin/discount-codes/${free.json.code.id}`, { method: 'PATCH', token: s.admin, body: { isActive: false } })).status).toBe(200);
      expect((await api('/api/payments/quote', { method: 'POST', token: other.token, body: { code: `FREE-${tag}` } })).json.message).toMatch(/not active/);
      await api(`/api/admin/discount-codes/${free.json.code.id}`, { method: 'PATCH', token: s.admin, body: { isActive: true } });

      // 100% off: active at once, no payment step.
      const freeOrder = await api('/api/payments/create-order', { method: 'POST', token: other.token, body: { code: `FREE-${tag}` } });
      expect(freeOrder.json).toMatchObject({ free: true });
      expect((await api('/api/users/me', { token: other.token })).json.membershipActive).toBe(true);

      const codes = await api('/api/admin/discount-codes', { token: s.admin });
      expect(codes.json.data.find((c) => c.id === pct.json.code.id).usedCount).toBe(1);
      expect(codes.json.data.find((c) => c.id === free.json.code.id).usedCount).toBe(1);
      expect(codes.json.data.find((c) => c.id === personal.json.code.id).usedCount).toBe(0);
      const payments = await api('/api/admin/payments', { token: s.admin });
      expect(payments.json.data.find((p) => p.member?.id === coder.id)).toMatchObject({ paidInr: 2800, discountInr: 700, code: `OFF20-${tag}` });
      expect(payments.json.data.find((p) => p.member?.id === other.id)).toMatchObject({ paidInr: 0, method: 'FREE_CODE' });
      expect((await api('/api/admin/payments', { token: coder.token })).status).toBe(403);
    });

    it("lets admins give a free year, and shows each member's membership", async () => {
      const lucky = await joinAs(`lucky.${run}@example.com`, 'Lucky Free', {}, { pay: false });
      expect((await api('/api/jobs', { token: lucky.token })).status).toBe(402);
      expect((await api(`/api/admin/users/${lucky.id}/membership`, { method: 'POST', token: lucky.token, body: { action: 'grant-year' } })).status).toBe(403);
      const grant = await api(`/api/admin/users/${lucky.id}/membership`, { method: 'POST', token: s.admin, body: { action: 'grant-year' } });
      expect(grant.status, grant.text).toBe(200);
      expect((await api('/api/jobs', { token: lucky.token })).status).toBe(200);
      const members = await api('/api/admin/users/subscriptions', { token: s.admin });
      expect(members.json.find((u) => u.id === lucky.id).membership).toEqual({ status: 'ACTIVE', type: 'ADMIN_FREE' });
      expect(members.json.find((u) => u.email === RAVI).membership.type).toBe('PAID');
    });

    it('ignores webhooks unless they are signed with the webhook secret', async () => {
      const res = await api('/api/payments/webhook', { method: 'POST', body: { event: 'payment.captured', payload: { payment: { entity: { order_id: 'order_x', id: 'pay_x', amount: 350000, currency: 'INR', status: 'captured' } } } } });
      expect([400, 503]).toContain(res.status);
    });
  });

  describe('admin', () => {
    it('is admin-only and reports counts', async () => {
      expect((await api('/api/admin/metrics', { token: s.asha })).status).toBe(403);
      const metrics = await api('/api/admin/metrics', { token: s.admin });
      expect(metrics.json.totalMembers).toBeGreaterThanOrEqual(3);
      const analytics = await api('/api/admin/analytics', { token: s.admin });
      expect(analytics.json.usersAchievedJob).toBeGreaterThanOrEqual(1);
      const members = await api('/api/admin/users/subscriptions', { token: s.admin });
      expect(members.json.find((u) => u.email === RAVI)).toMatchObject({ jobsAppliedCount: 2, jobsAchievedCount: 1 });
    });

    it('blocking takes effect on the next request', async () => {
      await api(`/api/admin/users/${s.raviId}/block`, { method: 'PATCH', token: s.admin, body: { blocked: true } });
      expect((await api('/api/users/me', { token: s.ravi })).status).toBe(403);
      await api(`/api/admin/users/${s.raviId}/block`, { method: 'PATCH', token: s.admin, body: { blocked: false } });
      expect((await api('/api/users/me', { token: s.ravi })).status).toBe(200);
    });

    it("won't reject an approved member; delete is soft", async () => {
      expect((await api(`/api/admin/users/${s.raviId}/reject`, { method: 'DELETE', token: s.admin })).status).toBe(400);
      expect((await api(`/api/admin/users/${s.raviId}`, { method: 'DELETE', token: s.admin })).json.message).toBe('User deleted');
      expect((await api('/api/users/me', { token: s.ravi })).status).toBe(401);
      expect((await api('/api/auth/login', { method: 'POST', body: { email: RAVI, password: PASSWORD } })).status).toBe(401);
      const incoming = await api('/api/applications/incoming', { token: s.asha });
      expect(incoming.json.some((a) => a.id === s.app)).toBe(true);
    });

    it('imports legacy members without passwords and skips existing accounts', async () => {
      const email = `legacy.${run}@example.com`;
      const csv = `email,name,company\n${email},"Lee, Gacy",Wayne\n${ADMIN_EMAIL},Admin,X\nnot-an-email,Bad,Y\n`;
      const form = new FormData();
      form.set('file', new File([csv], 'members.csv', { type: 'text/csv' }));
      const res = await api('/api/admin/import-legacy', { method: 'POST', token: s.admin, form });
      expect(res.json).toMatchObject({ success: true, imported: 1, skipped: 2 });
      const noPassword = await api('/api/auth/login', { method: 'POST', body: { email, password: 'anything-123' } });
      // Same answer as a wrong password, so login can't reveal that the account exists.
      expect(noPassword.status).toBe(401);
      expect(noPassword.json.code).toBe('INVALID_CREDENTIALS');
    });

    it('collects feedback for admins', async () => {
      expect((await api('/api/feedback', { method: 'POST', token: s.asha, body: { subject: '', message: 'x' } })).status).toBe(400);
      await api('/api/feedback', { method: 'POST', token: s.asha, body: { subject: `Hello ${run}`, message: 'Great app' } });
      const list = await api('/api/admin/feedback', { token: s.admin });
      expect(list.json.find((f) => f.subject === `Hello ${run}`).user).toMatchObject({ fullName: 'Asha Menon', email: ASHA });
    });
  });

  describe('LinkedIn popup', () => {
    it('is off when not configured and rejects a forged state', async () => {
      expect((await api('/api/auth/linkedin/url')).status).toBe(503);
      const cb = await api('/api/auth/linkedin/callback?code=abc&state=forged', { ip: freshIp() });
      expect(cb.text).toContain('LinkedIn sign-in expired');
      expect(cb.text).not.toContain("'*'");
    });
  });
});
