/**
 * Sessions: an HS256 JWT in the httpOnly `token` cookie.
 *
 * Every request re-reads the user from the database, so blocking, deleting or demoting someone
 * takes effect immediately. (Before, the role and access came from the token itself and stayed
 * valid until it expired.) Tokens issued by the previous jsonwebtoken code use the same secret and
 * algorithm, so existing sessions keep working.
 */
import { SignJWT, jwtVerify } from 'jose';
import { cookies } from 'next/headers';
import prisma from '@/lib/db';
import { forbidden, HttpError, unauthorized } from '@/lib/http';
import { hasActiveMembership } from '@/lib/membership';
import { paymentsEnabled } from '@/lib/settings';

export const SESSION_COOKIE = 'token';

function secretKey() {
  const secret = process.env.JWT_SECRET;
  if (!secret) throw new Error('JWT_SECRET environment variable is missing');
  return new TextEncoder().encode(secret);
}

function sessionSeconds() {
  const ms = Number.parseInt(process.env.JWT_EXPIRATION_MS || '86400000', 10);
  return Math.max(60, Math.floor((Number.isFinite(ms) ? ms : 86400000) / 1000));
}

export async function signSession(user) {
  return new SignJWT({ email: user.email, role: user.role, sv: user.sessionVersion ?? 0 })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(user.id)
    .setIssuedAt()
    .setExpirationTime(`${sessionSeconds()}s`)
    .sign(secretKey());
}

export async function setSessionCookie(token) {
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: sessionSeconds(),
  });
}

/** Ends every session of this user (all devices): their existing tokens stop working at once. */
export async function revokeSessions(userId) {
  await prisma.user.update({ where: { id: userId }, data: { sessionVersion: { increment: 1 } } });
}

export async function clearSessionCookie() {
  (await cookies()).set(SESSION_COOKIE, '', {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: 0,
  });
}

async function readToken(request) {
  // The cookie is what the app uses. A Bearer header is accepted for API clients and tests;
  // some pages still send "Bearer null" from old localStorage code, which is ignored.
  const header = request.headers.get('authorization');
  if (header && header.startsWith('Bearer ')) {
    const token = header.slice(7).trim();
    if (token && token !== 'null' && token !== 'undefined') return token;
  }
  return (await cookies()).get(SESSION_COOKIE)?.value || null;
}

/** The signed-in user (fresh from the database), or null. Deleted users never count. */
export async function getSessionUser(request) {
  const token = await readToken(request);
  if (!token) return null;
  let payload;
  try {
    ({ payload } = await jwtVerify(token, secretKey(), { algorithms: ['HS256'] }));
  } catch {
    return null;
  }
  if (typeof payload.sub !== 'string') return null;
  const user = await prisma.user.findFirst({ where: { id: payload.sub, deletedAt: null } });
  // A token from before the last logout or password change is no longer valid, even if copied.
  if (!user || (payload.sv ?? 0) !== user.sessionVersion) return null;
  return user;
}

/**
 * Requires an approved, unblocked user with an active membership (admins always pass).
 * `{ allowUnpaid: true }` is only for what an unpaid member needs: their own session (/users/me)
 * and paying (/payments/*).
 */
export async function requireUser(request, { allowUnpaid = false } = {}) {
  const user = await getSessionUser(request);
  if (!user) throw unauthorized();
  if (user.isBlocked) throw forbidden('Your account is blocked. Please contact the admin.', 'ACCOUNT_BLOCKED');
  if (!user.isVerified) throw forbidden('Your account is pending admin approval.', 'ACCOUNT_PENDING');
  // With payments switched off (Admin → Settings) every approved member gets in.
  if (!allowUnpaid && !hasActiveMembership(user) && (await paymentsEnabled())) {
    throw new HttpError(402, 'Your BuddyLift membership is not active. Please pay or renew to continue.', 'MEMBERSHIP_REQUIRED');
  }
  return user;
}

export async function requireAdmin(request) {
  // Admins never need a membership; anyone else gets "admin only", paid or not.
  const user = await requireUser(request, { allowUnpaid: true });
  if (user.role !== 'ADMIN') throw forbidden('Admin access required.', 'ADMIN_REQUIRED');
  return user;
}
