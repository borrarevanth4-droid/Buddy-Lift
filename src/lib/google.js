import { timeoutSignal } from '@/utils/timeoutSignal';

/**
 * "Continue with Google" sign-in (OpenID Connect, authorization-code flow, plain fetch, no SDK).
 * /api/auth/google/start → Google → /api/auth/google/callback, which signs the member in or creates
 * their account (lib/googleSignIn.js). Google proves the email, so it stands in for the email code;
 * admin approval, blocks and rejections still apply through assertCanSignIn.
 */
export const STATE_COOKIE = 'bl_google_state';
export const INVITE_COOKIE = 'bl_google_invite';
export const COOKIE_PATH = '/api/auth/google';

export function googleConfigured() {
  return Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);
}

export function redirectUri() {
  if (process.env.GOOGLE_REDIRECT_URI) return process.env.GOOGLE_REDIRECT_URI;
  return `${new URL(process.env.FRONTEND_URL || 'http://localhost:5185').origin}/api/auth/google/callback`;
}

export function authorizeUrl(state) {
  const params = new URLSearchParams({
    response_type: 'code',
    client_id: process.env.GOOGLE_CLIENT_ID,
    redirect_uri: redirectUri(),
    scope: 'openid email profile',
    state,
    prompt: 'select_account',
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${params}`;
}

/** Exchanges the code and reads who signed in: { email, emailVerified, name }. Throws on failure. */
export async function fetchGoogleUser(code) {
  const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'authorization_code',
      code,
      redirect_uri: redirectUri(),
      client_id: process.env.GOOGLE_CLIENT_ID,
      client_secret: process.env.GOOGLE_CLIENT_SECRET,
    }),
    signal: timeoutSignal(15_000),
  });
  if (!tokenRes.ok) throw new Error(`token exchange ${tokenRes.status}`);
  const { access_token: accessToken } = await tokenRes.json();
  if (!accessToken) throw new Error('no access token');

  // Read straight from Google over TLS with the token just issued to this app.
  const infoRes = await fetch('https://openidconnect.googleapis.com/v1/userinfo', {
    headers: { Authorization: `Bearer ${accessToken}` },
    signal: timeoutSignal(15_000),
  });
  if (!infoRes.ok) throw new Error(`userinfo ${infoRes.status}`);
  const info = await infoRes.json();
  return {
    email: typeof info.email === 'string' ? info.email.trim().toLowerCase() : '',
    emailVerified: info.email_verified === true || info.email_verified === 'true',
    name: typeof info.name === 'string' ? info.name.trim().slice(0, 120) : '',
  };
}
