import { timingSafeEqual } from 'crypto';
import { cookies } from 'next/headers';
import { fetchLinkedInProfile, postMessagePage, STATE_COOKIE } from '@/lib/linkedin';

function html(body) {
  return new Response(body, { headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' } });
}

function sameState(a, b) {
  if (!a || !b) return false;
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

/**
 * LinkedIn redirects the onboarding popup here. The page posts the profile to the opener window and
 * closes; it never signs anyone in. (v2 logged in, or created a verified account for, any LinkedIn
 * user, skipping admin approval, and never checked the OAuth state.)
 */
export async function GET(request) {
  const params = new URL(request.url).searchParams;
  const appOrigin = new URL(process.env.FRONTEND_URL || 'http://localhost:5185').origin;

  const jar = await cookies();
  const expected = jar.get(STATE_COOKIE)?.value;
  jar.set(STATE_COOKIE, '', { path: '/api/auth/linkedin', maxAge: 0 });

  const code = params.get('code');
  if (params.get('error') || !code) {
    return html(postMessagePage({ success: false, error: 'LinkedIn sign-in was cancelled.' }, appOrigin));
  }
  if (!sameState(expected, params.get('state'))) {
    return html(postMessagePage({ success: false, error: 'LinkedIn sign-in expired. Please try again.' }, appOrigin));
  }
  try {
    const profile = await fetchLinkedInProfile(code);
    return html(postMessagePage({ success: true, ...profile }, appOrigin));
  } catch (err) {
    console.error('[linkedin] callback failed:', err.message);
    return html(postMessagePage({ success: false, error: 'Failed to connect LinkedIn. You can enter your URL manually.' }, appOrigin));
  }
}
