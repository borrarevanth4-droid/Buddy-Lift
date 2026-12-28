<p align="center"><img src="public/logo-wordmark.png" alt="BuddyLift" height="64"></p>

<p align="center"><b>An invite-only job referral network: members post referrals, others apply, and AI-ranked matching puts the right jobs in front of the right people.</b></p>

<p align="center">
  <a href="https://buddylift.in">Live site</a> ·
  <a href="https://buddylift-test.vercel.app">Test deployment (latest features)</a> ·
  <a href="https://github.com/borrarevanth4-droid/Buddy-Lift/tree/live">live branch</a>
</p>

<p align="center">
  <img alt="License: All rights reserved" src="https://img.shields.io/badge/license-all%20rights%20reserved-red">
  <img alt="Next.js 15" src="https://img.shields.io/badge/Next.js-15-black">
  <img alt="React 18" src="https://img.shields.io/badge/React-18-149eca">
  <img alt="PostgreSQL" src="https://img.shields.io/badge/PostgreSQL-Prisma%205-336791">
  <img alt="Gemini" src="https://img.shields.io/badge/AI-Google%20Gemini-4285F4">
  <img alt="Tests" src="https://img.shields.io/badge/unit%20tests-224%20passing-2EC4B6">
</p>

---

## Overview

> This branch is the newest version. The [`live`](https://github.com/borrarevanth4-droid/Buddy-Lift/tree/live)
> branch is the version running at buddylift.in. Snapshot of code developed in a shared repository.

BuddyLift is a full-stack web app for referral-driven hiring inside a trusted community. Members join
by invitation, are approved by an admin, upload a resume once, and then get a personal feed of
referrals ranked by how well each job fits them. Referrers post jobs in seconds (even from a photo of
a job poster) and receive applications from matching members. The referrer decides whom to forward.

It's built as one Next.js 15 application (App Router pages and API routes together), backed by
PostgreSQL on Supabase. It's deployed on Vercel in the Mumbai region, next to the database.

## Screenshots

<p align="center">
  <img src="docs/screenshots/feed.jpg" alt="Feed: referrals ranked by match score" width="49%">
  <img src="docs/screenshots/job-match.jpg" alt="Job details with the match breakdown" width="49%">
</p>
<p align="center">
  <img src="docs/screenshots/post-referral.jpg" alt="Post a Referral, with auto-fill from a photo" width="49%">
  <img src="docs/screenshots/dark-mode.jpg" alt="Dark mode" width="49%">
</p>
<p align="center">
  <img src="docs/screenshots/mobile.jpg" alt="Phone layout" width="32%">
</p>

<sub>From the test environment, with test accounts only.</sub>

## My role

BuddyLift began as a Java app by another developer. I took the project over on 26 October 2026
and rebuilt it from scratch in Next.js, using the old version only as a reference for what it
should do. Everything in this repository is my work:

- **Product and back end:** the account flow (email codes, admin approval, Google sign-in), referral
  posting and applications, payments, the admin dashboard, and the security hardening listed in
  `docs/MERGE_NOTES.md`.
- **Matching and AI:** rule-based skill extraction and match scoring, Gemini resume and poster
  reading with the rules as a fallback, and AI match scores that are worked out only when a job or
  profile changes.
- **Front end:** the feed, Post a Referral flow, phone layout, dark mode and installable app.
- **Operations:** Supabase and Vercel setup, the separate test environment, email providers and DNS.

I used AI coding assistants (Claude Code) throughout, to write and review code; I decided what to
build, checked the changes, and tested them on the test site before anything went live.

## Key features

**AI-assisted profiles and posts**
- **Resume reading.** A member uploads a PDF and the onboarding form fills itself in: name, role,
  company, city, years of experience and skills. Google Gemini reads the text, and rule-based parsers
  fill any gaps and take over completely if the AI is unavailable.
- **Scanned resumes.** Image-only PDFs are rendered page by page and read with **Tesseract OCR in the
  browser**, so no image leaves the device for OCR.
- **Job posts from a photo.** A referrer photographs a job poster and the form is filled in: title,
  company, location, work type, experience, salary, contact, skills. Gemini reads the image directly.
  The fallback is browser OCR with a custom clean-up step that untangles two-column posters (using word
  bounding boxes), strips icon noise and drops low-confidence fragments.

**AI job matching**
- Every member sees a **match percentage** on each job. Gemini scores member–job pairs like a recruiter
  would, giving credit for related skills, seniority, and location only where the job is on-site.
- **Event-driven and cost-aware.** Scores are computed only when a job is posted or edited, or a
  profile changes, never on page load. Pairs are scored 15 per request, and a SHA-256 fingerprint of
  each pair's inputs means unchanged pairs are never sent again.
- **Privacy by design.** For match scoring, the model sees only skills, years, role and city. Resume
  text is sent to Gemini only to fill in the profile.
- A deterministic **weighted scorer** (skills 55%, role, experience and location 15% each, with partial
  credit for related skills from a curated skills taxonomy) covers any pair the AI hasn't scored yet.

**Accounts and security**
- Email sign-up with hashed one-time codes and attempt limits, **Sign in with Google** (OAuth 2.0 /
  OpenID Connect, state checked in constant time), and admin approval that covers every sign-in path.
- JWT sessions in httpOnly cookies, rate limiting, cross-site write protection, private resume
  storage, and API responses built through mappers so raw database rows are never exposed.
- Payments through Razorpay with server-side signature verification.

**Product and UX**
- Mobile-first interface with dark mode, an installable PWA, iOS-style navigation and pull to refresh.
- Admin dashboard: approvals, CSV member import, jobs and applications overview, payments, an email
  log, and live switches (for example turning admin approval or optional emails on and off).
- Transactional email with automatic failover between providers (Zoho, then Brevo) and a
  daily-quota guard.

## Architecture

```
Browser (React 18, Tailwind v4, framer-motion)
  │   OCR in the browser: tesseract.js + unpdf (scanned resumes, poster fallback)
  ▼
Next.js 15 API routes (Vercel, bom1)
  ├── lib/ai.js         Gemini over REST, JSON-only answers, timeout, null on failure
  ├── lib/aiExtract.js  resume and job-post extraction, merged with rule-based parsers
  ├── lib/aiMatch.js    batched, fingerprinted match scoring (runs after the response)
  ├── lib/matching.js   deterministic weighted scorer and skills taxonomy
  └── lib/login.js      one sign-in gate for email, Google and password-setup links
  ▼
PostgreSQL (Supabase) via Prisma 5        Cloudinary (private resumes)   Zoho / Brevo (email)
```

**Engineering decisions**
- **AI can never break a page.** Every AI call returns `null` on any failure, and each caller has a
  rule-based answer ready. Prompts tell the model to ignore instructions inside documents, as a guard
  against prompt injection. Prompts and answers are never logged.
- **No SDKs where `fetch` will do.** Gemini, Google OAuth and the email providers are called over
  plain HTTPS, keeping dependencies small.
- **Separate test environment.** A separate Vercel project and database for trying features before
  they reach members.

## Tech stack

| Area | Technology |
|---|---|
| Frontend | React 18, Next.js 15 App Router, Tailwind CSS v4, framer-motion, lucide-react |
| Backend | Next.js API routes, Zod validation, jose (JWT), bcryptjs |
| Data | PostgreSQL (Supabase), Prisma 5, 21 migrations |
| AI and documents | Google Gemini (Flash-Lite), tesseract.js OCR, unpdf (pdf.js) |
| Integrations | Google OAuth, Razorpay, Cloudinary, Zoho and Brevo email, LinkedIn |
| Quality | Vitest (224 unit tests), end-to-end suite; tests and a production build are run before every deploy |
| Hosting | Vercel (Mumbai region) |

## Run it locally

```bash
cp .env.example .env.local      # fill in DATABASE_URL, DIRECT_URL, JWT_SECRET at minimum
npm install                     # also runs prisma generate
npm run db:deploy               # apply migrations (see "Database" below for an existing Supabase DB)
ADMIN_EMAIL=you@example.com ADMIN_PASSWORD='a long password' npm run seed:admin
npm run dev                     # http://localhost:5185
```

Without the optional services, local development still works:

| Not set | What happens |
|---|---|
| `BREVO_API_KEY` and `ZOHO_EMAIL_API_KEY` | Emails (including sign-up and reset codes) are written to `.dev-mail/` as HTML files |
| `CLOUDINARY_*` | Resumes are stored in `.uploads/` |
| `RAZORPAY_*` | Payments use a mock order that the server confirms |
| `LINKEDIN_*` | The "connect LinkedIn" button reports that it isn't configured |

In production, an email key (`BREVO_API_KEY` and/or `ZOHO_EMAIL_API_KEY`; tried in order: Zoho, then Brevo), `CLOUDINARY_*` and `RAZORPAY_*` are required.

## How people join

1. **Sign up** on `/login` with email or **Continue with Google** (optionally with an invitation code from a member's email link).
2. **Verify the email** with the 6-digit code. This confirms the address only. Google sign-ups skip this, because Google has already verified the address.
3. **An admin approves** the account on the Admin page. The member gets an approval email.
4. **Log in**, pay for a year's membership (Razorpay), and complete onboarding: upload a resume (the details fill themselves in) and confirm skills.

Members imported from CSV are approved straight away and set their password with **Forgot password**.

## Project structure

```
src/app/          pages (App Router) and the API (src/app/api/**/route.js)
src/views/        one component per screen
src/components/   shared UI (admin sections in src/components/admin/)
src/lib/          server-only logic used by the API
src/utils/        client-safe helpers and hooks
prisma/           database schema and migrations
public/           icons, logos, service worker
scripts/          admin seeding, env loader, service checks
tests/            unit (Vitest) and end-to-end suites
docs/             design and security notes
```

## Database

Schema and 21 migrations live in `prisma/` (Prisma 5). Apply them with `npm run db:deploy` and check
the state with `npm run db:status`; both read `.env.local`.

Take a Supabase backup first (Database → Backups), as with any production migration.

## Tests

```bash
npm test                        # unit tests: matching, parsing, escaping, payment signatures
```

End-to-end (every API route through a real server and database):

```bash
# 1. An empty PostgreSQL database (never production)
export DATABASE_URL=postgres://... DIRECT_URL=postgres://...
npm run db:deploy
ADMIN_EMAIL=admin@example.com ADMIN_PASSWORD=admin-password-123 npm run seed:admin

# 2. Start the app WITHOUT Brevo, Cloudinary or Razorpay keys
#    (move .env.local aside if it has them), then in another terminal:
JWT_SECRET=test-secret FRONTEND_URL=http://localhost:5185 npm run dev
E2E_BASE_URL=http://localhost:5185 npm run test:e2e
```

## Deploying (Vercel)

- Set every variable from `.env.example`. `DATABASE_URL` should be Supabase's pooled URL with
  `?pgbouncer=true`; `DIRECT_URL` the session/direct URL used for migrations.
- `FRONTEND_URL` must be the deployed URL (email links, LinkedIn popup origin).
- Register `LINKEDIN_REDIRECT_URI` (`<FRONTEND_URL>/api/auth/linkedin/callback`) in the LinkedIn app.
- Run `npm run db:deploy` against Supabase before or during each deploy that adds a migration.

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` / `build` / `start` | Next.js on port 5185 |
| `npm test` / `npm run test:e2e` | Unit / end-to-end tests |
| `npm run db:deploy` / `db:status` | Apply / check migrations (reads `.env.local`) |
| `npm run seed:admin` | Create or update the admin from `ADMIN_EMAIL` / `ADMIN_PASSWORD` |
| `node scripts/test-brevo-api.js` | Send a test email with `BREVO_API_KEY` |

See `docs/MERGE_NOTES.md` for a summary of the security design.

## License

**Copyright © 2026 BuddyLift. All rights reserved.** This code is shared for viewing and evaluation
only. Copying, modifying, deploying or reusing it, in whole or in part, or using the BuddyLift name and
logos, needs written permission. See [LICENSE](LICENSE).
