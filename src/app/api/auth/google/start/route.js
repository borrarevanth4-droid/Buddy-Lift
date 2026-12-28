import { randomBytes } from 'crypto';
import { cookies } from 'next/headers';
import { clientIp } from '@/lib/http';
import { authorizeUrl, COOKIE_PATH, googleConfigured, INVITE_COOKIE, STATE_COOKIE } from '@/lib/google';
import { withinRateLimit } from '@/lib/rate-limit';

const back = (request, error) => Response.redirect(new URL(`/login?google=${error}`, request.url), 302);

/** Starts "Continue with Google": a one-time state in a cookie, then off to Google. ?invite=CODE is kept. */
export async function GET(request) {
  if (!googleConfigured()) return back(request, 'off');
  if (!(await withinRateLimit(`google-start:ip:${clientIp(request)}`, 30, 15 * 60))) return back(request, 'busy');

  const state = randomBytes(24).toString('base64url');
  const jar = await cookies();
  const opts = { httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax', path: COOKIE_PATH, maxAge: 600 };
  jar.set(STATE_COOKIE, state, opts);
  const invite = new URL(request.url).searchParams.get('invite');
  if (invite && /^[A-Za-z0-9-]{4,40}$/.test(invite)) jar.set(INVITE_COOKIE, invite, opts);
  else jar.set(INVITE_COOKIE, '', { ...opts, maxAge: 0 });

  return Response.redirect(authorizeUrl(state), 302);
}
