import { z } from 'zod';
import { clientIp, errorJson, handle, json, parseJson } from '@/lib/http';
import { findSetupLinkUser } from '@/lib/passwordSetup';
import { rateLimit } from '@/lib/rate-limit';

const schema = z.object({ token: z.string().max(100) });

/** Is this set-password link still usable? Returns the name and email to greet them with. */
export const POST = handle(async (request) => {
  await rateLimit(`set-password-check:ip:${clientIp(request)}`, 30, 15 * 60);
  const { token } = await parseJson(request, schema);
  const found = await findSetupLinkUser(token);
  if (!found) {
    return errorJson(400, 'This link has expired or was already used. Ask for a new one below, or use Forgot password on the sign-in page.', 'SETUP_LINK_INVALID');
  }
  // Only the holder of the emailed link sees this, so showing their own email is fine.
  return json({ valid: true, email: found.user.email, fullName: found.user.fullName });
});
