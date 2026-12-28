import { z } from 'zod';
import { requireUser } from '@/lib/auth';
import { HttpError, errorJson, handle, json, parseJson } from '@/lib/http';
import { extraEmailsEnabled } from '@/lib/settings';
import { createInvitation } from '@/lib/invitations';
import { rateLimit } from '@/lib/rate-limit';
import { emailField } from '@/lib/validation';

const schema = z.object({ email: emailField });

/**
 * Emails a colleague an invitation code locked to their address. The answer is the same whether or
 * not that email already has an account (members can't use this to check who has joined); an
 * existing member simply isn't emailed.
 */
export const POST = handle(async (request) => {
  const user = await requireUser(request);
  const { email } = await parseJson(request, schema);
  // Not limited before: a member could use BuddyLift to send bulk email.
  await rateLimit(`invite-buddy:${user.id}`, 20, 60 * 60);
  if (!(await extraEmailsEnabled())) {
    return errorJson(409, 'Email invitations are paused right now. Share buddylift.in with your colleague so they can sign up.', 'EMAILS_OFF');
  }
  try {
    await createInvitation(email, user.id);
  } catch (err) {
    if (!(err instanceof HttpError && err.code === 'ALREADY_REGISTERED')) throw err;
  }
  return json({ message: `Invitation sent to ${email}.` });
});
