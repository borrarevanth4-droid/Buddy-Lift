import bcrypt from 'bcryptjs';
import { randomBytes, randomInt } from 'crypto';

// Cost 12 for new hashes; existing cost-10 hashes still verify.
const SALT_ROUNDS = 12;

export async function hashPassword(password) {
  return bcrypt.hash(password, SALT_ROUNDS);
}

export async function verifyPassword(password, hash) {
  return bcrypt.compare(password, hash);
}

/** 6-digit one-time code from a cryptographic RNG (was Math.random). */
export function generateOtp() {
  return String(randomInt(0, 1_000_000)).padStart(6, '0');
}

// No I, O, 0 or 1 so codes are easy to read out and type.
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

/** Random invitation code. Callers check uniqueness against the database. */
export function generateInvitationCode(length = 8) {
  let code = '';
  for (let i = 0; i < length; i++) code += CODE_CHARS[randomInt(CODE_CHARS.length)];
  return code;
}

export function generateRandomString(length = 32) {
  return randomBytes(length).toString('hex');
}

// bcrypt hash of a random string: compared against when an email doesn't exist, so a missing
// account takes as long to reject as a wrong password.
export const DUMMY_PASSWORD_HASH = '$2b$12$5aQqpZThbZno0tjThIP/ceAHN5.PSFcINsO/I4eRUKaE0kyK3HymG';
