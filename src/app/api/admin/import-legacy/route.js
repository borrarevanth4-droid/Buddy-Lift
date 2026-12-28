import prisma from '@/lib/db';
import { requireAdmin } from '@/lib/auth';
import { sendAccountAddedEmail, sendSafely } from '@/lib/email';
import { SETUP_LINK_DAYS, createSetupLink } from '@/lib/passwordSetup';
import { MAX_ROWS, rowsFromCsv } from '@/lib/csvImport';
import { errorJson, handle, json, parseForm } from '@/lib/http';
import { uniqueMemberCode } from '@/lib/invitations';
import { extraEmailsEnabled } from '@/lib/settings';
import { isUniqueViolation } from '@/lib/users';
import { logUser } from '@/lib/userLog';

export const maxDuration = 300; // one "set your password" email per imported member

const MAX_CSV_BYTES = 5 * 1024 * 1024;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Bulk-add legacy members from a CSV (or JSON { users: [...] }). They're approved straight away and
 * each gets an email with a one-time "set your password" link (lib/passwordSetup.js). Existing emails are skipped. Passwords are never
 * accepted in the import (v2 allowed plain-text passwords in the JSON form).
 */
export const POST = handle(async (request) => {
  const admin = await requireAdmin(request);

  let users;
  let truncated = 0;
  if ((request.headers.get('content-type') || '').includes('application/json')) {
    const body = await request.json().catch(() => ({}));
    users = Array.isArray(body.users) ? body.users.slice(0, MAX_ROWS) : [];
  } else {
    const form = await parseForm(request);
    const file = form.get('file');
    if (!file || typeof file === 'string' || file.size === 0) return errorJson(400, 'Please upload a CSV file.', 'MISSING_FILE');
    if (file.size > MAX_CSV_BYTES) return errorJson(400, 'The CSV must be 5 MB or smaller.', 'FILE_TOO_LARGE');
    const parsed = rowsFromCsv(await file.text());
    if (parsed.error) return errorJson(400, parsed.error, 'INVALID_CSV');
    users = parsed.users;
    truncated = parsed.truncated;
  }
  if (!users.length) return errorJson(400, 'No users found to import.', 'MISSING_USERS');

  const emailsOn = await extraEmailsEnabled();
  const results = { created: 0, skipped: 0, errors: [] };
  for (const raw of users) {
    const email = String(raw.email || '').trim().toLowerCase();
    if (!EMAIL_RE.test(email)) {
      results.skipped++;
      results.errors.push(`${email || 'unknown'}: invalid email`);
      continue;
    }
    const fullName = String(raw.fullName || '').trim() || email.split('@')[0];
    const existing = await prisma.user.findUnique({ where: { email }, select: { deletedAt: true } });
    if (existing) {
      results.skipped++;
      results.errors.push(existing.deletedAt ? `${email}: was removed; restore them in Members → Removed members` : `${email}: already has an account`);
      continue;
    }
    let created;
    try {
      created = await prisma.user.create({
        data: {
          email,
          fullName: fullName.slice(0, 255),
          role: 'LEGACY',
          joinedVia: 'ADMIN_ADDED',
          isLegacyMember: true,
          isVerified: true,
          approvedAt: new Date(),
          emailVerifiedAt: null,
          invitationCode: await uniqueMemberCode(),
          currentCompany: raw.currentCompany ? String(raw.currentCompany).slice(0, 255) : null,
          designation: raw.designation ? String(raw.designation).slice(0, 255) : null,
          location: raw.location ? String(raw.location).slice(0, 255) : null,
          phoneNumber: raw.phoneNumber ? String(raw.phoneNumber).slice(0, 20) : null,
        },
      });
    } catch (err) {
      if (!isUniqueViolation(err)) throw err;
      results.skipped++;
      results.errors.push(`${email}: phone number already in use`);
      continue;
    }
    results.created++;
    if (emailsOn) await sendSafely(sendAccountAddedEmail, email, fullName, await createSetupLink(created.id), SETUP_LINK_DAYS);
    await logUser(created.id, 'ADMIN_ADDED', { actorId: admin.id, device: false });
  }

  if (!emailsOn && results.created) results.errors.push('Extra emails are switched off (Admin → Requests), so no set-password emails were sent. New members can use Forgot password on the sign-in page to set one.');
  if (truncated) results.errors.push(`Only the first ${MAX_ROWS} rows were imported; ${truncated} more were not. Split the file and import the rest.`);

  await logUser(admin.id, 'ADMIN_IMPORTED', { device: false, detail: `${results.created} added, ${results.skipped} skipped` });
  return json({
    success: true,
    message: `Import complete: ${results.created} created, ${results.skipped} skipped`,
    imported: results.created,
    skipped: results.skipped,
    errors: results.errors,
  });
});
