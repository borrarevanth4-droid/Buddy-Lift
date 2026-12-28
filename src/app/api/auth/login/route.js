import { z } from 'zod';
import prisma from '@/lib/db';
import { DUMMY_PASSWORD_HASH, verifyPassword } from '@/lib/crypto';
import { clientIp, errorJson, handle, parseJson } from '@/lib/http';
import { admitIfOpen, assertCanSignIn, completeLogin } from '@/lib/login';
import { rateLimit } from '@/lib/rate-limit';
import { emailField, loginPasswordField } from '@/lib/validation';
import { logUser } from '@/lib/userLog';

const schema = z.object({ email: emailField, password: loginPasswordField });
// One answer for a wrong password, an unknown email, and an account that has no password yet,
// so the login form can't be used to check who is a member.
const INVALID = 'Invalid email or password. If an admin added you and you never set a password, use Forgot password.';

export const POST = handle(async (request) => {
  // Many members can share one network (office, college Wi-Fi); the per-email limit below stops guessing.
  await rateLimit(`login:ip:${clientIp(request)}`, 60, 15 * 60);
  const { email, password } = await parseJson(request, schema);
  await rateLimit(`login:email:${email}`, 10, 15 * 60);

  let user = await prisma.user.findFirst({ where: { email, deletedAt: null } });
  if (!user || !user.passwordHash) {
    // Same work and the same answer whether or not the account exists.
    await verifyPassword(password, DUMMY_PASSWORD_HASH);
    return errorJson(401, INVALID, 'INVALID_CREDENTIALS');
  }
  if (!(await verifyPassword(password, user.passwordHash))) {
    await logUser(user.id, 'LOGIN_FAILED', { request, detail: 'Wrong password' });
    return errorJson(401, INVALID, 'INVALID_CREDENTIALS');
  }

  user = await admitIfOpen(user);
  try {
    assertCanSignIn(user);
  } catch (err) {
    await logUser(user.id, 'LOGIN_FAILED', { request, detail: err?.code === 'ACCOUNT_BLOCKED' ? 'Account is blocked' : err?.code === 'ACCOUNT_PENDING' ? 'Waiting for approval' : err?.code === 'ACCOUNT_REJECTED' ? 'Request was rejected' : 'Email not verified' });
    throw err;
  }
  return completeLogin(user);
});
