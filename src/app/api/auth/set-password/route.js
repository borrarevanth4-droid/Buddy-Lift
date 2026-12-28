import { z } from 'zod';
import prisma from '@/lib/db';
import { hashPassword } from '@/lib/crypto';
import { clientIp, errorJson, handle, parseJson } from '@/lib/http';
import { completeLogin } from '@/lib/login';
import { findSetupLinkUser, useSetupLink } from '@/lib/passwordSetup';
import { rateLimit } from '@/lib/rate-limit';
import { passwordField } from '@/lib/validation';
import { logUser } from '@/lib/userLog';

const schema = z.object({ token: z.string().max(100), password: passwordField });

const EXPIRED = 'This link has expired or was already used. Ask for a new one below, or use Forgot password on the sign-in page.';

/**
 * Sets the password from an emailed "set your password" link, then signs the member in.
 * Opening the link proves they own the inbox, so the email counts as verified.
 */
export const POST = handle(async (request) => {
  await rateLimit(`set-password:ip:${clientIp(request)}`, 20, 15 * 60);
  const { token, password } = await parseJson(request, schema);

  const found = await findSetupLinkUser(token);
  if (!found || !(await useSetupLink(found.tokenId))) return errorJson(400, EXPIRED, 'SETUP_LINK_INVALID');

  const updated = await prisma.user.update({
    where: { id: found.user.id },
    data: {
      passwordHash: await hashPassword(password),
      emailVerifiedAt: found.user.emailVerifiedAt ?? new Date(),
      sessionVersion: { increment: 1 }, // any older session ends
    },
  });
  await logUser(updated.id, 'PASSWORD_SET', { request, detail: 'From the set-password link' });
  return completeLogin(updated, 'Password set. Welcome to BuddyLift!');
});
