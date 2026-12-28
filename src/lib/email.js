import { extraEmailsEnabled } from '@/lib/settings';
import { recordEmail } from '@/lib/systemLog';
import prisma from '@/lib/db';

function getFromAddress() {
  return process.env.SMTP_FROM || process.env.SMTP_USER || process.env.EMAIL_USER || 'no-reply@buddylift.in';
}

// Each service only sends from a sender verified with it, so Zoho can have its own (ZOHO_FROM).
function getZohoFromAddress() {
  return (process.env.ZOHO_FROM || '').trim() || getFromAddress();
}

// Mailjet's sender must be verified with Mailjet too (MAILJET_FROM, falls back to ZOHO_FROM, then SMTP_FROM).
function getMailjetFromAddress() {
  return (process.env.MAILJET_FROM || '').trim() || getZohoFromAddress();
}

function getBrevoApiKey() {
  // Using the SMTP_PASS variable to store the Brevo API key to avoid adding new env vars,
  // or explicitly checking BREVO_API_KEY
  return process.env.BREVO_API_KEY || process.env.SMTP_PASS;
}

// Up to three email services, tried in order: Zoho (paid credits) first; if it fails (for example out
// of credits), Brevo while it has sent fewer than BREVO_DAILY_LIMIT in the last 24 hours, then Mailjet
// while under MAILJET_DAILY_LIMIT. Past its quota Mailjet holds emails until the next day, too late for
// a 10-minute code, so it is skipped then; Brevo past its quota is still tried last. Only services
// with a key are used.
const ZOHO_DEFAULT_URL = 'https://cpaas.zoho.com/v1.1/email';
const BREVO_DEFAULT_DAILY_LIMIT = 290; // Brevo free allows 300 a day; a small margin for timing
const MAILJET_URL = 'https://api.mailjet.com/v3.1/send';
const MAILJET_DEFAULT_DAILY_LIMIT = 190; // Mailjet free allows 200 a day
const SENT_VIA = { brevo: 'Sent via Brevo', zoho: 'Sent via Zoho', mailjet: 'Sent via Mailjet' };
const PROVIDER_NAME = { brevo: 'Brevo', zoho: 'Zoho', mailjet: 'Mailjet' };

function getZohoApiKey() {
  return (process.env.ZOHO_EMAIL_API_KEY || '').trim();
}

function getZohoApiUrl() {
  const url = (process.env.ZOHO_EMAIL_API_URL || '').trim();
  return url.startsWith('https://') ? url : ZOHO_DEFAULT_URL;
}

function getMailjetKeys() {
  const key = (process.env.MAILJET_API_KEY || '').trim();
  const secret = (process.env.MAILJET_SECRET_KEY || '').trim();
  return key && secret ? { key, secret } : null;
}

function dailyLimit(name, fallback) {
  const n = Number.parseInt(process.env[name] || '', 10);
  return Number.isFinite(n) && n >= 0 ? n : fallback;
}

/** The services that have a key, in no particular order. */
export function emailProviders() {
  return [getBrevoApiKey() && 'brevo', getZohoApiKey() && 'zoho', getMailjetKeys() && 'mailjet'].filter(Boolean);
}

function isEmailConfigured() {
  return emailProviders().length > 0;
}

/** A service's sends in the last 24 hours (rolling, so no calendar day can go over the limit). */
async function sentLast24h(provider) {
  try {
    return await prisma.emailLog.count({ where: { status: 'SENT', reason: SENT_VIA[provider], createdAt: { gte: new Date(Date.now() - 86_400_000) } } });
  } catch {
    return 0; // log unreadable: try the service; if its quota is used up, the next one is tried
  }
}

/** The order to try the services in for the next email. */
export async function providerOrder() {
  const have = emailProviders();
  if (have.length < 2) return have;
  const brevoOpen = have.includes('brevo') && (await sentLast24h('brevo')) < dailyLimit('BREVO_DAILY_LIMIT', BREVO_DEFAULT_DAILY_LIMIT);
  const mailjetOpen = have.includes('mailjet') && (await sentLast24h('mailjet')) < dailyLimit('MAILJET_DAILY_LIMIT', MAILJET_DEFAULT_DAILY_LIMIT);
  const order = [];
  if (have.includes('zoho')) order.push('zoho');
  if (brevoOpen) order.push('brevo');
  if (mailjetOpen) order.push('mailjet');
  if (have.includes('brevo') && !brevoOpen) order.push('brevo'); // over its quota: last resort
  return order;
}

/** Zoho wants "Zoho-enczapikey <key>"; the key may be saved with or without that prefix. */
function zohoAuthHeader(key) {
  return /^Zoho-enczapikey\s/i.test(key) ? key : `Zoho-enczapikey ${key}`;
}

async function sendViaZoho(to, subject, htmlBody) {
  const response = await fetch(getZohoApiUrl(), {
    method: 'POST',
    headers: { accept: 'application/json', 'content-type': 'application/json', authorization: zohoAuthHeader(getZohoApiKey()) },
    body: JSON.stringify({
      from: { address: getZohoFromAddress(), name: FROM_NAME },
      to: [{ email_address: { address: to } }],
      subject,
      htmlbody: htmlBody,
    }),
    signal: AbortSignal.timeout(15_000),
  });
  if (!response.ok) {
    // Only Zoho's error code/message is kept (never the request, which holds the recipient).
    const data = await response.json().catch(() => ({}));
    const detail = data?.error?.code || data?.data?.error_code || data?.error?.message || data?.data?.message || 'unknown error';
    throw new Error(`Zoho responded ${response.status}: ${String(detail).slice(0, 120)}`);
  }
}

async function sendViaMailjet(to, subject, htmlBody) {
  const { key, secret } = getMailjetKeys();
  const response = await fetch(MAILJET_URL, {
    method: 'POST',
    headers: { accept: 'application/json', 'content-type': 'application/json', authorization: `Basic ${Buffer.from(`${key}:${secret}`).toString('base64')}` },
    body: JSON.stringify({ Messages: [{ From: { Email: getMailjetFromAddress(), Name: FROM_NAME }, To: [{ Email: to }], Subject: subject, HTMLPart: htmlBody }] }),
    signal: AbortSignal.timeout(15_000),
  });
  const data = await response.json().catch(() => ({}));
  const message = data?.Messages?.[0];
  if (!response.ok || (message && message.Status !== 'success')) {
    // Only Mailjet's error code/message is kept (never the request, which holds the recipient).
    const err = message?.Errors?.[0];
    const detail = err?.ErrorCode || err?.ErrorMessage || data?.ErrorMessage || 'unknown error';
    throw new Error(`Mailjet responded ${response.status}: ${String(detail).slice(0, 120)}`);
  }
}

async function sendViaBrevo(to, subject, htmlBody) {
  const response = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: { accept: 'application/json', 'api-key': getBrevoApiKey(), 'content-type': 'application/json' },
    body: JSON.stringify({ sender: { name: FROM_NAME, email: getFromAddress() }, to: [{ email: to }], subject, htmlContent: htmlBody }),
    signal: AbortSignal.timeout(15_000),
  });
  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(`Brevo responded ${response.status}: ${errorData.message || 'unknown error'}`);
  }
}

// =========================================================================
//  BRAND CONFIGURATIONS & HELPERS (Ported from com.buddylift.service.EmailService)
// =========================================================================

const FROM_NAME    = "BuddyLift Platform";
// Base address for every button in our emails. On Vercel, a missing or localhost FRONTEND_URL
// falls back to the project's live address, so emailed links never point at someone's laptop.
const APP_URL = (() => {
  const configured = (process.env.FRONTEND_URL || '').trim().replace(/\/+$/, '');
  const live = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  if (live && (!configured || /localhost|127\.0\.0\.1/.test(configured))) return `https://${live}`;
  return configured || 'http://localhost:5185';
})();
export const appUrl = () => APP_URL;

// ── Brand colours ──────────────────────────────────────────────────────
const COLOR_BG       = "#0d1117";
const COLOR_CARD     = "#161b22";
const COLOR_BORDER   = "#2d333b";
const COLOR_PRIMARY  = "#4ade80";   // forest green accent
const COLOR_TEXT     = "#e6edf3";
const COLOR_MUTED    = "#8b949e";
const COLOR_BTN_TEXT = "#0d1117";

// Recipients and codes are never logged.
function log(type) {
  console.log(`[EmailService] Dispatching ${type}`);
}

// Always sent: the one-time codes (sign-up and password reset), and the "you already have an account"
// note that a sign-up with an existing email gets instead of a code. Every other email goes out only
// while the admin switch "Extra emails" is on. send() answers whether the email went out.
const ESSENTIAL_KINDS = new Set(['Verification code', 'Password reset code', 'Someone tried to sign up with this email']);

async function send(to, subject, htmlBody, kind = 'Email') {
  if (!ESSENTIAL_KINDS.has(kind) && !(await extraEmailsEnabled())) {
    await recordEmail(to, kind, 'SKIPPED', 'Extra emails are switched off');
    return false;
  }
  if (!isEmailConfigured()) {
    if (process.env.NODE_ENV === 'production') {
      console.error('[EmailService] No email key is set (BREVO_API_KEY, ZOHO_EMAIL_API_KEY or MAILJET_API_KEY); email not sent.');
      await recordEmail(to, kind, 'FAILED', 'Email service is not set up (BREVO_API_KEY / ZOHO_EMAIL_API_KEY / MAILJET_API_KEY missing)');
      return false;
    }
    // Local development: write the email to .dev-mail/ (git-ignored) so codes can be read there
    // instead of being printed to the console.
    const { mkdir, writeFile } = await import('fs/promises');
    const path = await import('path');
    const dir = path.join(process.cwd(), '.dev-mail');
    await mkdir(dir, { recursive: true });
    const slug = subject.replace(/[^A-Za-z0-9]+/g, '-').slice(0, 60);
    await writeFile(path.join(dir, `${Date.now()}-${slug}.html`), `<!-- To: ${to} | Subject: ${subject} -->\n${htmlBody}`);
    console.log('[EmailService] No email key set; email written to .dev-mail/');
    await recordEmail(to, kind, 'SENT', 'Local test: saved to .dev-mail');
    return true;
  }

  const failures = [];
  let lastError;
  for (const provider of await providerOrder()) {
    try {
      if (provider === 'zoho') await sendViaZoho(to, subject, htmlBody);
      else if (provider === 'mailjet') await sendViaMailjet(to, subject, htmlBody);
      else await sendViaBrevo(to, subject, htmlBody);
      await recordEmail(to, kind, 'SENT', SENT_VIA[provider]);
      return true;
    } catch (e) {
      lastError = e;
      const why = e.name === 'TimeoutError' ? `${PROVIDER_NAME[provider]} did not answer in 15 s` : e.message;
      console.error('[EmailService] Failed to send email:', why);
      failures.push(why);
    }
  }
  await recordEmail(to, kind, 'FAILED', failures.join(' | '));
  throw lastError;
}

/** Sends without failing the request: the action already happened, a lost email is only logged. */
export async function sendSafely(sendFn, ...args) {
  try {
    await sendFn(...args);
  } catch {
    // already logged in send()
  }
}

/** Wraps content in the branded HTML shell */
function buildEmail(title, content, ctaUrl, ctaLabel) {
  let ctaSection = "";
  if (ctaUrl && ctaLabel) {
    ctaSection = `<div style="text-align:center;margin:32px 0 0;">` +
      `<a href="${ctaUrl}" style="display:inline-block;padding:14px 36px;` +
      `background:${COLOR_PRIMARY};color:${COLOR_BTN_TEXT};` +
      `text-decoration:none;font-weight:700;font-size:14px;border-radius:6px;` +
      `letter-spacing:0.3px;">${ctaLabel}</a></div>`;
  }

  return `<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8">` +
    `<meta name="viewport" content="width=device-width,initial-scale=1">` +
    `<title>${escHtml(title)}</title></head>` +
    `<body style="margin:0;padding:0;background:${COLOR_BG};font-family:'Segoe UI',Arial,sans-serif;">` +
    `<table width="100%" cellpadding="0" cellspacing="0" style="background:${COLOR_BG};padding:40px 16px;">` +
    `<tr><td align="center">` +
    `<!-- Card -->` +
    `<table width="600" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%;">` +
    `<tr><td style="background:${COLOR_CARD};border:1px solid ${COLOR_BORDER};` +
    `border-radius:12px;overflow:hidden;">` +
    `<!-- Header bar -->` +
    `<div style="background:linear-gradient(135deg,#1a2a1a 0%,#162416 100%);` +
    `padding:32px 40px;border-bottom:1px solid ${COLOR_BORDER};">` +
    `<img src="${APP_URL}/logo-dark-wordmark.png" alt="BuddyLift" height="36" style="display:block;height:36px;width:auto;border:0;">` +
    `<h1 style="margin:8px 0 0;font-size:22px;font-weight:700;color:${COLOR_TEXT};">${escHtml(title)}</h1>` +
    `</div>` +
    `<!-- Body -->` +
    `<div style="padding:36px 40px;color:${COLOR_TEXT};font-size:15px;line-height:1.7;">` +
    content +
    ctaSection +
    `</div>` +
    `<!-- Footer -->` +
    `<div style="padding:24px 40px;border-top:1px solid ${COLOR_BORDER};">` +
    `<p style="margin:0;font-size:12px;color:${COLOR_MUTED};line-height:1.6;">` +
    `This email was sent by the BuddyLift platform. If you believe you received this message in error, ` +
    `please disregard it. This is an autogenerated email.` +
    `</p>` +
    `<p style="margin:12px 0 0;font-size:12px;color:${COLOR_MUTED};">` +
    `BuddyLift &mdash; Private Professional Referral Network` +
    `</p></div>` +
    `</td></tr></table>` +
    `</td></tr></table>` +
    `</body></html>`;
}

/** Renders a highlighted code / OTP block */
function codeBlock(code) {
  return `<div style="margin:0;padding:20px;background:${COLOR_BG};` +
    `border:1px dashed ${COLOR_BORDER};border-radius:8px;text-align:center;">` +
    `<span style="font-family:monospace;font-size:26px;font-weight:700;` +
    `letter-spacing:6px;color:${COLOR_PRIMARY};">${escHtml(code)}</span>` +
    `</div>`;
}

/** Renders a numbered step list */
function steps(items) {
  let sb = `<ol style="margin:0 0 0 0;padding:0 0 0 20px;">`;
  for (const item of items) {
    sb += `<li style="margin:0 0 10px;color:${COLOR_TEXT};font-size:14px;">` +
      `${item}</li>`;
  }
  sb += `</ol>`;
  return sb;
}

/** Minimal HTML entity escaping to prevent injection in email templates */
function escHtml(input) {
  if (input == null) return "";
  return String(input)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

// =========================================================================
//  PUBLIC API (Ported from com.buddylift.service.EmailService)
// =========================================================================

/** Send OTP email */
export async function sendOtpEmail(to, otp) {
  log("OTP email", to);
  const subject = "Your BuddyLift Verification Code";
  const body = buildEmail(
    "Verify Your Identity",
    `<p style="margin:0 0 20px;">You requested a one-time verification code to access your BuddyLift account. ` +
    `Please use the code below. It will expire in <strong>10 minutes</strong>.</p>` +
    `<!-- OTP Box -->` +
    `<div style="background-color:#0f1115;border-radius:8px;padding:24px;text-align:center;margin:32px 0;">` +
    `  <div style="font-family:'Courier New',Courier,monospace;font-size:32px;font-weight:bold;letter-spacing:8px;color:${COLOR_PRIMARY};user-select:all;-webkit-user-select:all;-moz-user-select:all;-ms-user-select:all;cursor:pointer;" title="Double-click to select">` +
    `    ${otp}` +
    `  </div>` +
    `</div>` +
    `<p style="margin:0;font-size:12px;color:#6b7280;">If you did not initiate this request, you may safely disregard this email. Your account remains secure.</p>`,
    null, null
  );
  return send(to, subject, body, "Verification code");
}

/** Password reset verification OTP email (Custom Next.js endpoint) */
export async function sendPasswordResetEmail(to, otp) {
  log("Password reset email", to);
  const subject = "BuddyLift — Password Reset Request";
  const body = buildEmail(
    "Reset Your Password",
    `<p style="margin:0 0 24px;">You requested to reset your BuddyLift password. ` +
    `Please use the reset code below. It will expire in <strong>10 minutes</strong>.</p>` +
    codeBlock(otp) +
    `<p style="margin:24px 0 0;color:${COLOR_MUTED};font-size:13px;">If you did not initiate this request, ` +
    `you may safely disregard this email — your password will remain unchanged.</p>`,
    null, null
  );
  return send(to, subject, body, "Password reset code");
}

/** Admin-initiated invitation email */
export async function sendInvitationEmail(to, code, inviterName = null, inviterTitle = null) {
  log("Admin invitation email", to);
  const subject = "You Have Been Invited to Join BuddyLift";

  let inviterSection = "";
  if (inviterName && inviterName.trim() !== "") {
    inviterSection = `<div style="margin:0 0 24px;padding:16px 20px;background:${COLOR_BG};` +
      `border-left:3px solid ${COLOR_PRIMARY};border-radius:4px;">` +
      `<p style="margin:0;font-size:13px;color:${COLOR_MUTED};">Invited by</p>` +
      `<p style="margin:4px 0 0;font-size:15px;color:${COLOR_TEXT};font-weight:600;">${escHtml(inviterName)}</p>` +
      (inviterTitle ? `<p style="margin:2px 0 0;font-size:13px;color:${COLOR_MUTED};">${escHtml(inviterTitle)}</p>` : "") +
      `</div>`;
  }

  const body = buildEmail(
    "Welcome to BuddyLift",
    `<p style="margin:0 0 20px;">You have been personally invited to join <strong>BuddyLift</strong> — ` +
    `the exclusive, invite-only professional referral network where members help each other secure ` +
    `meaningful career opportunities.</p>` +
    inviterSection +
    `<p style="margin:0 0 12px;font-weight:600;color:${COLOR_TEXT};">How to get started:</p>` +
    steps([
      "Click the button below. It opens the <strong>Sign Up</strong> form with your code filled in.",
      "Sign up with your email address <strong>" + escHtml(to) + "</strong> and choose a password.",
      "Enter the 6-digit code we email you to confirm your address.",
      "The admin team will then approve your account and email you."
    ]) +
    `<p style="margin:24px 0 8px;font-weight:600;color:${COLOR_TEXT};">Your Invitation Code</p>` +
    codeBlock(code) +
    `<p style="margin:16px 0 0;font-size:13px;color:${COLOR_MUTED};">This code is linked exclusively to your ` +
    `email address and cannot be transferred. Please keep it confidential.</p>`,
    `${APP_URL}/login?email=${encodeURIComponent(to)}&code=${encodeURIComponent(code)}`,
    "Access BuddyLift"
  );
  return send(to, subject, body, "Invitation (from admin)");
}

/** Buddy-initiated invitation email */
export async function sendBuddyInvitationEmail(to, referralCode, buddyName, buddyDesignation = null, buddyCompany = null) {
  log("Buddy invitation email", to);
  const subject = "A BuddyLift Member Has Invited You to Join";

  const company = (buddyCompany && buddyCompany.trim() !== "") ? buddyCompany : null;
  const designation = (buddyDesignation && buddyDesignation.trim() !== "") ? buddyDesignation : null;

  let referrerDesc = escHtml(buddyName);
  if (designation !== null && company !== null) referrerDesc += ", " + escHtml(designation) + " at " + escHtml(company);
  else if (company !== null) referrerDesc += " at " + escHtml(company);
  else if (designation !== null) referrerDesc += ", " + escHtml(designation);

  const body = buildEmail(
    "You Have Been Invited to Join BuddyLift",
    `<p style="margin:0 0 20px;"><strong>${escHtml(buddyName)}</strong> has personally ` +
    `invited you to join <strong>BuddyLift</strong> — an exclusive professional referral network.</p>` +
    `<p style="margin:0 0 20px;">BuddyLift is designed to help career-driven individuals connect and secure high-quality opportunities through trusted, direct referrals. By joining, you'll gain access to curated job postings and a community of professionals eager to support each other.</p>` +
    `<div style="margin:0 0 24px;padding:16px 20px;background:${COLOR_BG};` +
    `border-left:3px solid ${COLOR_PRIMARY};border-radius:4px;">` +
    `<p style="margin:0;font-size:13px;color:${COLOR_MUTED};">Invited by</p>` +
    `<p style="margin:4px 0 0;font-size:15px;color:${COLOR_TEXT};font-weight:600;">${referrerDesc}</p>` +
    `</div>` +
    `<p style="margin:0 0 12px;font-weight:600;color:${COLOR_TEXT};">Getting Started:</p>` +
    steps([
      "Click the button below to visit the sign-up page.",
      "Create your account quickly and easily.",
      "Set up your profile to start exploring opportunities and connecting with peers."
    ]) +
    `<p style="margin:24px 0 8px;font-weight:600;color:${COLOR_TEXT};">Your Invitation Code</p>` +
    codeBlock(referralCode) +
    `<p style="margin:20px 0 0;font-size:13px;color:${COLOR_MUTED};">We look forward to seeing you inside BuddyLift.</p>`,
    `${APP_URL}/login?email=${encodeURIComponent(to)}&code=${encodeURIComponent(referralCode)}`,
    "Sign Up to BuddyLift"
  );
  return send(to, subject, body, "Invitation (from a member)");
}

/** Welcome email for newly onboarded users */
export async function sendWelcomeEmail(to, fullName = null) {
  log("Welcome email", to);
  const subject = "Welcome to BuddyLift — Your Exclusive Professional Network";
  const body = buildEmail(
    "Welcome to BuddyLift",
    `<p style="margin:0 0 20px;">Dear <strong>${escHtml(fullName)}</strong>,</p>` +
    `<p style="margin:0 0 20px;">Welcome to <strong>BuddyLift</strong> — your exclusive professional referral network. We are thrilled to have you onboard.</p>` +
    `<p style="margin:0 0 20px;">BuddyLift is designed to connect exceptional talent with exclusive career opportunities through trusted referrals. By bypassing traditional algorithms, we empower our members to support one another in achieving their professional goals.</p>` +
    `<p style="margin:0 0 12px;font-weight:600;color:${COLOR_TEXT};">What you can do next:</p>` +
    steps([
      "<strong>Explore Job Listings:</strong> Browse curated roles posted directly by other members.",
      "<strong>Request Referrals:</strong> Connect with peers who can vouch for your skills.",
      "<strong>Expand Your Network:</strong> Build meaningful relationships with driven professionals."
    ]) +
    `<p style="margin:20px 0 0;">We look forward to witnessing your career growth and the value you'll bring to the community.</p>`,
    `${APP_URL}/feed`,
    "View Posted Jobs"
  );
  return send(to, subject, body, "Welcome");
}

/** Account approval email — sent when admin approves a pending user */
export async function sendApprovalEmail(to, fullName, inviterName = null) {
  log("Approval email", to);
  const subject = "Your BuddyLift Account Has Been Approved";

  let inviterSection = "";
  if (inviterName && inviterName.trim() !== "") {
    inviterSection = `<p style="margin:0 0 20px;">Your referral from <strong>${escHtml(inviterName)}` +
      `</strong> has been verified and your account has been approved by the BuddyLift administration team.</p>`;
  } else {
    inviterSection = `<p style="margin:0 0 20px;">Your application to BuddyLift has been reviewed and ` +
      `approved by the administration team.</p>`;
  }

  const body = buildEmail(
    "Account Approved",
    `<p style="margin:0 0 20px;">Dear <strong>${escHtml(fullName)}</strong>,</p>` +
    inviterSection +
    `<p style="margin:0 0 20px;">You may now log in to BuddyLift using your registered email address. ` +
    `As this is your first login, you will be guided through a brief account setup to establish your password ` +
    `and complete your professional profile.</p>` +
    `<p style="margin:0 0 20px;">Once set up, you will have access to the platform's referral network, ` +
    `job listings, and professional community.</p>`,
    `${APP_URL}/login`,
    "Log In to BuddyLift"
  );
  return send(to, subject, body, "Account approved");
}

/** Sent when an admin restores a removed member: they can sign in again. */
export async function sendAccountRestoredEmail(to, fullName) {
  log("Account restored email");
  const subject = "Your BuddyLift account is active again";
  const body = buildEmail(
    "Welcome back",
    `<p style="margin:0 0 20px;">Dear <strong>${escHtml(fullName || 'member')}</strong>,</p>` +
    `<p style="margin:0 0 20px;">Your BuddyLift account has been restored by the BuddyLift team. ` +
    `You can sign in again with your email and password.</p>` +
    `<p style="margin:0 0 20px;">Forgot your password? Use <strong>Forgot password</strong> on the sign-in page ` +
    `and we will email you a code.</p>`,
    `${APP_URL}/login`,
    "Sign In to BuddyLift"
  );
  return send(to, subject, body, "Account restored");
}

/** Account rejection email — sent when admin declines a pending user */
export async function sendRejectionEmail(to, fullName) {
  log("Rejection email", to);
  const subject = "Update Regarding Your BuddyLift Access Request";
  const body = buildEmail(
    "Application Status Update",
    `<p style="margin:0 0 20px;">Dear <strong>${escHtml(fullName)}</strong>,</p>` +
    `<p style="margin:0 0 20px;">Thank you for your interest in joining BuddyLift. After careful review ` +
    `of your application, we are unable to approve your request at this time.</p>` +
    `<p style="margin:0 0 20px;">As an invite-only platform, we carefully manage community growth to ` +
    `maintain the quality of our professional network. This decision does not reflect on your professional ` +
    `standing, and we appreciate your understanding.</p>` +
    `<p style="margin:0;">We wish you continued success in your professional endeavours.</p>`,
    null, null
  );
  return send(to, subject, body, "Request not accepted");
}

/**
 * An admin added this person (single whitelist or CSV import). The button opens the
 * set-password page; after that they finish their profile and are in.
 */
export async function sendAccountAddedEmail(to, fullName, setupUrl, days = 7) {
  log("Account added email", to);
  const subject = "You've been added to BuddyLift: set your password";
  const body = buildEmail(
    "Welcome to BuddyLift",
    `<p style="margin:0 0 20px;">${fullName && fullName !== to.split('@')[0] ? `Dear <strong>${escHtml(fullName)}</strong>,` : 'Hello,'}</p>` +
    `<p style="margin:0 0 20px;">You've been added to <strong>BuddyLift</strong>, the invite-only network where ` +
    `members share job referrals at their companies. Your account is already approved.</p>` +
    `<p style="margin:0 0 12px;font-weight:600;color:${COLOR_TEXT};">To get started:</p>` +
    steps([
      "Click <strong>Set your password</strong> below.",
      "Choose a password for <strong>" + escHtml(to) + "</strong>.",
      "Complete your profile and upload your resume to see referrals that match you.",
    ]) +
    `<p style="margin:20px 0 0;font-size:13px;color:${COLOR_MUTED};">This link works once and expires in ${days} days. ` +
    `If it has expired, open BuddyLift and use <strong>Forgot password</strong> with this email address.</p>`,
    setupUrl,
    "Set your password"
  );
  return send(to, subject, body, "Set your password link");
}

/**
 * Someone signed up with an email that already has an account. Sign-up answers the same way for
 * every email (so it can't reveal who is a member); the real owner learns about it here instead.
 */
export async function sendAccountExistsEmail(to, fullName, pendingApproval) {
  log("Account exists email", to);
  const subject = "Someone tried to sign up to BuddyLift with your email";
  const body = buildEmail(
    "You already have an account",
    `<p style="margin:0 0 20px;">Dear <strong>${escHtml(fullName || 'member')}</strong>,</p>` +
    `<p style="margin:0 0 20px;">Someone just tried to create a BuddyLift account with this email address, ` +
    `but you already have one, so nothing was changed.</p>` +
    (pendingApproval
      ? `<p style="margin:0 0 20px;">Your account is waiting for admin approval. We will email you as soon as it is approved.</p>`
      : `<p style="margin:0 0 20px;">If it was you, just sign in. If you forgot your password, use <strong>Forgot password</strong> on the sign-in page.</p>`) +
    `<p style="margin:0;">If it wasn't you, you can ignore this email. Your account is safe.</p>`,
    pendingApproval ? null : `${APP_URL}/login`,
    pendingApproval ? null : "Sign in to BuddyLift"
  );
  return send(to, subject, body, "Someone tried to sign up with this email");
}

/** Job achievement email — sent to congratulate a user on securing a role */
export async function sendJobAchievementEmail(to, userName, role, company) {
  log("Job achievement email", to);
  const subject = "Congratulations on Your New Role at " + company + "!";
  const body = buildEmail(
    "Celebrating Your Success",
    `<p style="margin:0 0 20px;">Dear <strong>${escHtml(userName)}</strong>,</p>` +
    `<p style="margin:0 0 20px;">On behalf of the entire BuddyLift community, we want to extend our warmest congratulations to you on successfully securing the <strong>${escHtml(role)}</strong> position at <strong>${escHtml(company)}</strong>!</p>` +
    `<p style="margin:0 0 20px;">We are thrilled to see our members reach new milestones and advance their careers. Your success is a testament to your hard work, and it inspires the rest of our professional network.</p>` +
    `<p style="margin:0 0 20px;">We look forward to seeing your continued growth and hope you'll share your experiences to help guide and uplift other members in the BuddyLift community.</p>` +
    `<p style="margin:0;">Wishing you the absolute best in your new role.</p>`,
    APP_URL, "Visit BuddyLift"
  );
  return send(to, subject, body, "Job achievement");
}

/** Application forwarded email — sent when a buddy forwards the resume to HR */
export async function sendApplicationForwardedEmail(to, userName, role, company, referrerName) {
  log("Application forwarded email", to);
  const subject = "Update: Your Application for " + role + " has been Forwarded to HR!";
  const body = buildEmail(
    "Application Status Update",
    `<p style="margin:0 0 20px;">Dear <strong>${escHtml(userName)}</strong>,</p>` +
    `<p style="margin:0 0 20px;">Great news! <strong>${escHtml(referrerName)}</strong> has officially forwarded your resume to the hiring team for the <strong>${escHtml(role)}</strong> position at <strong>${escHtml(company)}</strong>.</p>` +
    `<p style="margin:0 0 20px;">This means your application has passed the initial referrer review and is now in the hands of the HR department or hiring manager. The company's HR team might contact you shortly, so please actively check your email for any updates or interview requests.</p>` +
    `<p style="margin:0;">Best of luck with the next steps!</p>`,
    `${APP_URL}/activity`, "View Activity Dashboard"
  );
  return send(to, subject, body, "Application forwarded");
}
