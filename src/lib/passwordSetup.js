/**
 * "Set your password" links for members an admin added (single whitelist or CSV import).
 * The link carries a random 256-bit token; only its HMAC is stored. A link expires after 7 days,
 * works once, and issuing a new one cancels any older unused link for that member.
 */
import { createHmac, randomBytes } from 'crypto';
import prisma from '@/lib/db';
import { appUrl } from '@/lib/email';

export const SETUP_LINK_DAYS = 7;

function hashToken(token) {
  const secret = process.env.JWT_SECRET;
  if (!secret) throw new Error('JWT_SECRET environment variable is missing');
  return createHmac('sha256', secret).update(`password-setup:${token}`).digest('hex');
}

const looksLikeToken = (t) => typeof t === 'string' && /^[A-Za-z0-9_-]{40,64}$/.test(t);

/** Creates a fresh link for this member (older unused links stop working) and returns its URL. */
export async function createSetupLink(userId) {
  const token = randomBytes(32).toString('base64url');
  await prisma.$transaction([
    prisma.passwordSetupToken.deleteMany({ where: { userId, usedAt: null } }),
    prisma.passwordSetupToken.create({
      data: { userId, tokenHash: hashToken(token), expiresAt: new Date(Date.now() + SETUP_LINK_DAYS * 86_400_000) },
    }),
  ]);
  return `${appUrl()}/set-password?token=${token}`;
}

/** The member a still-valid link belongs to (not used, not expired, account active), or null. */
export async function findSetupLinkUser(token) {
  if (!looksLikeToken(token)) return null;
  const row = await prisma.passwordSetupToken.findUnique({ where: { tokenHash: hashToken(token) }, include: { user: true } });
  if (!row || row.usedAt || row.expiresAt <= new Date()) return null;
  const u = row.user;
  if (!u || u.deletedAt || u.isBlocked || !u.isVerified) return null;
  return { tokenId: row.id, user: u };
}

/** Marks the link used. Returns false if another request used it first (single use, race-safe). */
export async function useSetupLink(tokenId) {
  const { count } = await prisma.passwordSetupToken.updateMany({ where: { id: tokenId, usedAt: null }, data: { usedAt: new Date() } });
  return count === 1;
}
