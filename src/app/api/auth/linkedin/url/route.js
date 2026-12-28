import { randomBytes } from 'crypto';
import { cookies } from 'next/headers';
import { errorJson, handle, json } from '@/lib/http';
import { authorizeUrl, linkedInConfigured, STATE_COOKIE } from '@/lib/linkedin';

/** Starts the onboarding "connect LinkedIn" popup with a random state bound to a short-lived cookie. */
export const GET = handle(async () => {
  if (!linkedInConfigured()) return errorJson(503, 'LinkedIn is not configured.', 'LINKEDIN_NOT_CONFIGURED');
  const state = randomBytes(24).toString('base64url');
  (await cookies()).set(STATE_COOKIE, state, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/api/auth/linkedin',
    maxAge: 10 * 60,
  });
  return json({ url: authorizeUrl(state) });
});
