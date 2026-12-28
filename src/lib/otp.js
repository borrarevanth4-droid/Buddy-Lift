/**
 * One-time codes for email verification, password setup and password reset.
 * Stored as an HMAC (never the code itself), valid for 10 minutes, single use, and invalidated
 * after 5 wrong guesses; a wrong guess also shortens the remaining time to 2 minutes.
 */
import { createHmac, timingSafeEqual } from 'crypto';
import prisma from '@/lib/db';
import { generateOtp } from '@/lib/crypto';

const EXPIRY_MS = 10 * 60 * 1000;
const WRONG_ATTEMPT_WINDOW_MS = 2 * 60 * 1000;
export const MAX_OTP_ATTEMPTS = 5;

function hashCode(email, code) {
  const secret = process.env.JWT_SECRET;
  if (!secret) throw new Error('JWT_SECRET environment variable is missing');
  return createHmac('sha256', secret).update(`otp:${email}:${code}`).digest('hex');
}

export async function hasValidOtp(email) {
  const otp = await prisma.otpCache.findUnique({ where: { email } });
  return !!otp && otp.expiresAt > new Date();
}

/** Creates a fresh code (replacing any previous one) and returns it so it can be emailed. */
export async function issueOtp(email) {
  const code = generateOtp();
  const data = { codeHash: hashCode(email, code), attempts: 0, expiresAt: new Date(Date.now() + EXPIRY_MS) };
  await prisma.otpCache.upsert({ where: { email }, create: { email, ...data }, update: data });
  return code;
}

/** Checks a code. Consumes it on success; on failure counts the attempt. */
export async function verifyOtp(email, code) {
  if (typeof code !== 'string' || !/^\d{6}$/.test(code)) return false;
  const otp = await prisma.otpCache.findUnique({ where: { email } });
  if (!otp) return false;

  const now = new Date();
  if (otp.expiresAt <= now) {
    await prisma.otpCache.deleteMany({ where: { email } });
    return false;
  }

  const expected = Buffer.from(otp.codeHash, 'hex');
  const actual = Buffer.from(hashCode(email, code), 'hex');
  if (expected.length === actual.length && timingSafeEqual(expected, actual)) {
    // Conditional delete: if two requests race with the right code, only one wins.
    const { count } = await prisma.otpCache.deleteMany({ where: { email, codeHash: otp.codeHash } });
    return count === 1;
  }

  const attempts = otp.attempts + 1;
  if (attempts >= MAX_OTP_ATTEMPTS) {
    await prisma.otpCache.deleteMany({ where: { email } });
    return false;
  }
  const shortened = new Date(now.getTime() + WRONG_ATTEMPT_WINDOW_MS);
  await prisma.otpCache.updateMany({
    where: { email },
    data: { attempts, expiresAt: shortened < otp.expiresAt ? shortened : otp.expiresAt },
  });
  return false;
}
