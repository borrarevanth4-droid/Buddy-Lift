<p align="center"><img src="public/logo-wordmark.png" alt="BuddyLift" height="64"></p>

<p align="center"><b>An invite-only job referral network: members post referrals, others apply, and the referrer forwards the strongest candidates.</b></p>

<p align="center">
  <a href="https://buddylift.in">Live at buddylift.in</a> ·
  <a href="https://github.com/borrarevanth4-droid/Buddy-Lift/tree/main">main branch (newest version, with AI)</a>
</p>

<p align="center">
  <img alt="License: All rights reserved" src="https://img.shields.io/badge/license-all%20rights%20reserved-red">
  <img alt="Next.js 15" src="https://img.shields.io/badge/Next.js-15-black">
  <img alt="React 18" src="https://img.shields.io/badge/React-18-149eca">
  <img alt="PostgreSQL" src="https://img.shields.io/badge/PostgreSQL-Prisma%205-336791">
</p>

---

> **This branch is the version running at [buddylift.in](https://buddylift.in).** The newer version,
> with AI resume and job-post reading, AI match scores and Google sign-in, is on the
> [`main`](https://github.com/borrarevanth4-droid/Buddy-Lift/tree/main) branch. Snapshot of code
> developed in a shared repository.

## Key features

- **Invite-only membership:** sign-up with emailed one-time codes (stored as hashes, with attempt
  limits), admin approval, invitation links, and CSV import of members.
- **Referral feed with match scores:** skills are read from each resume and job with a curated skills
  taxonomy, and every job shows a weighted match score (skills, role, experience, location).
- **Post a referral from a photo:** a job poster is read with Tesseract OCR in the browser and the
  form fills itself in.
- **Payments:** yearly membership through Razorpay, with server-side signature checks and webhooks.
- **Admin dashboard:** approvals, members, jobs and applications, payments and an email log.
- **Security:** JWT sessions in httpOnly cookies, rate limits, cross-site write protection, private
  resume storage, and API responses built through mappers.
- **Mobile-first UI** with dark mode and an installable PWA.

**Stack:** Next.js 15 (App Router), React 18, Tailwind CSS v4, Prisma 5 on PostgreSQL (Supabase),
Cloudinary, Zoho, Brevo and Mailjet email, Razorpay, Vercel.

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
| `BREVO_API_KEY`, `ZOHO_EMAIL_API_KEY` and `MAILJET_*` | Emails (including sign-up and reset codes) are written to `.dev-mail/` as HTML files |
| `CLOUDINARY_*` | Resumes are stored in `.uploads/` |
| `RAZORPAY_*` | Payments use a mock order that the server confirms |
| `LINKEDIN_*` | The "connect LinkedIn" button reports that it isn't configured |

In production, an email key (`BREVO_API_KEY`, `ZOHO_EMAIL_API_KEY` and/or `MAILJET_*`; tried in order: Zoho, then Brevo and Mailjet within their daily limits), `CLOUDINARY_*` and `RAZORPAY_*` are required.

## How people join

1. **Sign up** on `/login` (optionally with an invitation code from a member's email link).
2. **Verify the email** with the 6-digit code. This confirms the address only.
3. **An admin approves** the account on the Admin page. The member gets an approval email.
4. **Log in**, pay for a year's membership (Razorpay), and complete onboarding (profile and resume).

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

Schema and 18 migrations live in `prisma/` (Prisma 5). Apply them with `npm run db:deploy` and check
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
