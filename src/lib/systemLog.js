import prisma from '@/lib/db';

/**
 * Email and error records for admins (Analytics → Logs, and each member's history). Never stores
 * codes, links, passwords, message text or full email addresses, and never breaks the request it
 * records: every write is best effort. Rows older than 90 days are deleted now and then.
 */
const KEEP_DAYS = 90;

/** "jane.doe.1234@gmail.com" → "ja***********@gmail.com". */
export function maskEmail(email) {
  const [name = '', domain = ''] = String(email || '').trim().toLowerCase().split('@');
  if (!domain) return '(no address)';
  const shown = name.slice(0, Math.min(2, Math.max(1, name.length - 1)));
  return `${shown}${'*'.repeat(Math.max(1, name.length - shown.length))}@${domain}`.slice(0, 80);
}

/** Removes anything that looks like an email address from free text. */
export function scrubEmails(text) {
  return String(text ?? '').replace(/[^\s@<>"'()]+@[^\s@<>"'()]+\.[a-z]{2,}/gi, '[email]');
}

const cut = (text, n) => scrubEmails(text).replace(/\s+/g, ' ').trim().slice(0, n);

async function pruneSometimes(model) {
  if (Math.random() > 0.02) return;
  const before = new Date(Date.now() - KEEP_DAYS * 24 * 60 * 60 * 1000);
  await prisma[model].deleteMany({ where: { createdAt: { lt: before } } }).catch(() => {});
}

/**
 * One email event. status: SENT | FAILED | NOT_SENT; kind: what the email is ("Verification code");
 * reason: why it failed or wasn't sent. Linked to the member with that address, if any.
 */
export async function recordEmail(to, kind, status, reason = null, userId = undefined) {
  try {
    const email = String(to || '').trim().toLowerCase();
    let id = userId;
    if (id === undefined) {
      id = email ? (await prisma.user.findUnique({ where: { email }, select: { id: true } }))?.id ?? null : null;
    }
    await prisma.emailLog.create({
      data: { userId: id, kind: cut(kind, 60) || 'Email', status, reason: reason ? cut(reason, 200) : null, toMasked: maskEmail(email) },
    });
    await pruneSometimes('emailLog');
  } catch {
    console.error('[systemLog] could not record an email event');
  }
}

/** An unexpected server error (the API answered 500). The query string is never kept. */
export async function recordError(request, err) {
  try {
    let path = '/';
    try { path = new URL(request?.url || '/', 'http://x').pathname; } catch { /* keep "/" */ }
    const message = err instanceof Error ? `${err.name}: ${err.message}` : String(err);
    await prisma.errorLog.create({
      data: { method: String(request?.method || 'GET').slice(0, 8), path: cut(path, 200), message: cut(message, 300) || 'Unknown error' },
    });
    await pruneSometimes('errorLog');
  } catch {
    console.error('[systemLog] could not record an error');
  }
}
