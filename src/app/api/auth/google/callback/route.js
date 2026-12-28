import { timingSafeEqual } from 'crypto';
import { cookies } from 'next/headers';
import { HttpError } from '@/lib/http';
import { COOKIE_PATH, fetchGoogleUser, googleConfigured, INVITE_COOKIE, STATE_COOKIE } from '@/lib/google';
import { userForGoogle } from '@/lib/googleSignIn';
import { startSession } from '@/lib/login';

function sameState(a, b) {
  if (!a || !b) return false;
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

// Error codes the login page turns into a message (views/AuthPage.jsx).
const REASONS = {
  GOOGLE_EMAIL_UNVERIFIED: 'unverified', ACCOUNT_REMOVED: 'removed', ADMIN_PASSWORD_ONLY: 'admin',
  ACCOUNT_BLOCKED: 'blocked', ACCOUNT_REJECTED: 'rejected', ACCOUNT_PENDING: 'pending', UNVERIFIED_EMAIL: 'failed',
};

/**
 * Google sends the browser back here. The state must match the cookie set by /start (stops a
 * forged sign-in); then the member is signed in or their account created (lib/googleSignIn.js).
 */
export async function GET(request) {
  const url = new URL(request.url);
  const to = (path) => Response.redirect(new URL(path, request.url), 302);

  const jar = await cookies();
  const expected = jar.get(STATE_COOKIE)?.value;
  const inviteCode = jar.get(INVITE_COOKIE)?.value || null;
  jar.set(STATE_COOKIE, '', { path: COOKIE_PATH, maxAge: 0 });
  jar.set(INVITE_COOKIE, '', { path: COOKIE_PATH, maxAge: 0 });

  if (!googleConfigured()) return to('/login?google=off');
  const code = url.searchParams.get('code');
  if (url.searchParams.get('error') || !code) return to('/login?google=cancelled');
  if (!sameState(expected, url.searchParams.get('state'))) return to('/login?google=expired');

  try {
    const user = await userForGoogle(await fetchGoogleUser(code), { inviteCode });
    await startSession(user);
    // Back through the login page: it notes the sign-in in the browser (as the email login does,
    // UserProvider only loads the session when that note is there), then opens the app.
    return to(`/login?google=ok&next=${user.resumeParsed ? 'feed' : 'onboarding'}`);
  } catch (err) {
    if (err instanceof HttpError) return to(`/login?google=${REASONS[err.code] || 'failed'}`);
    console.error('[google] sign-in failed:', err?.message?.split(':')[0] || 'error');
    return to('/login?google=failed');
  }
}
