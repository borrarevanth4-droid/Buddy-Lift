import { headers } from 'next/headers';
import prisma from '@/lib/db';

/** "Chrome on Android" from a user-agent string; never stores the raw string. */
export function deviceOf(ua) {
  if (!ua) return null;
  const browser = /Edg\//.test(ua) ? 'Edge'
    : /OPR\/|Opera/.test(ua) ? 'Opera'
    : /SamsungBrowser/.test(ua) ? 'Samsung Internet'
    : /Firefox\/|FxiOS/.test(ua) ? 'Firefox'
    : /Chrome\/|CriOS/.test(ua) ? 'Chrome'
    : /Safari\//.test(ua) ? 'Safari'
    : 'Browser';
  const os = /Android/.test(ua) ? 'Android'
    : /iPhone|iPad|iPod/.test(ua) ? 'iPhone/iPad'
    : /Windows/.test(ua) ? 'Windows'
    : /Mac OS X|Macintosh/.test(ua) ? 'Mac'
    : /Linux/.test(ua) ? 'Linux'
    : null;
  return os ? `${browser} on ${os}` : browser;
}

const DAY = 24 * 60 * 60 * 1000;
export const ROUTINE_ACTIONS = ['LOGIN', 'LOGOUT', 'LOGIN_FAILED', 'PASSWORD_RESET_REQUESTED'];

/** Keeps the log small: routine sign-in lines for 180 days, everything else for 3 years. */
export async function pruneUserLogs(now = Date.now()) {
  await prisma.userLog.deleteMany({ where: { action: { in: ROUTINE_ACTIONS }, createdAt: { lt: new Date(now - 180 * DAY) } } });
  await prisma.userLog.deleteMany({ where: { createdAt: { lt: new Date(now - 3 * 365 * DAY) } } });
}

/**
 * Adds a line to a member's activity log. Never throws: a log that can't be written must not break
 * sign-in or payment. Never pass passwords, tokens, codes or email addresses in `detail`.
 * `request` gives the device; without one the current request's headers are used, unless device: false.
 */
export async function logUser(userId, action, { detail = null, actorId = null, request = null, device = true } = {}) {
  if (!userId) return;
  try {
    let ua = null;
    if (device) {
      ua = request?.headers?.get('user-agent') ?? null;
      if (!ua && !request) ua = await headers().then((h) => h.get('user-agent')).catch(() => null);
    }
    await prisma.userLog.create({
      data: { userId, action, detail: detail ? String(detail).slice(0, 200) : null, device: deviceOf(ua), actorId },
    });
  } catch {
    console.error(`[userLog] could not record ${action}`);
  }
  if (Math.random() < 0.02) await pruneUserLogs().catch(() => {});
}
