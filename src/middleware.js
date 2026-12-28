import { NextResponse } from 'next/server';
import { jwtVerify } from 'jose';

/**
 * 1. CORS for /api, for frontends served from another origin (CORS_ORIGINS, comma-separated). The app's
 *    own pages are same-origin and don't need it. Unknown origins get no CORS headers.
 * 2. Cross-site write protection: a POST/PUT/PATCH/DELETE to /api that comes from another site's page
 *    (Origin header from an unknown origin) is refused, on top of the SameSite cookie.
 * 3. Admin pages are refused on the server to anyone whose session isn't an admin's, so their code and
 *    layout are never sent. The admin APIs check the database themselves on every request.
 */
const ALLOWED = (process.env.CORS_ORIGINS || '')
  .split(',')
  .map((o) => o.trim().replace(/\/+$/, ''))
  .filter(Boolean);

const CORS_HEADERS = {
  'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
  'Access-Control-Allow-Credentials': 'true',
  'Access-Control-Max-Age': '3600',
};

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

async function sessionRole(request) {
  const token = request.cookies.get('token')?.value;
  const secret = process.env.JWT_SECRET;
  if (!token || !secret) return null;
  try {
    const { payload } = await jwtVerify(token, new TextEncoder().encode(secret), { algorithms: ['HS256'] });
    return typeof payload.role === 'string' ? payload.role : null;
  } catch {
    return null;
  }
}

export async function middleware(request) {
  const { pathname } = request.nextUrl;

  if (!pathname.startsWith('/api/')) {
    const role = await sessionRole(request);
    if (role === 'ADMIN') return NextResponse.next();
    const to = request.nextUrl.clone();
    to.pathname = role ? '/feed' : '/login';
    to.search = '';
    return NextResponse.redirect(to);
  }

  const origin = request.headers.get('origin') || '';
  const sameOrigin = origin === request.nextUrl.origin;
  const allowed = origin !== '' && ALLOWED.includes(origin);

  if (request.method === 'OPTIONS') {
    return new NextResponse(null, {
      status: 204,
      headers: allowed ? { 'Access-Control-Allow-Origin': origin, Vary: 'Origin', ...CORS_HEADERS } : { Vary: 'Origin' },
    });
  }

  if (!SAFE_METHODS.has(request.method)) {
    const crossSite = origin ? !sameOrigin && !allowed : request.headers.get('sec-fetch-site') === 'cross-site';
    if (crossSite) {
      return NextResponse.json({ message: 'Request refused.', code: 'CROSS_SITE' }, { status: 403, headers: { 'Cache-Control': 'no-store' } });
    }
  }

  const response = NextResponse.next();
  response.headers.append('Vary', 'Origin');
  if (allowed) {
    response.headers.set('Access-Control-Allow-Origin', origin);
    for (const [k, v] of Object.entries(CORS_HEADERS)) response.headers.set(k, v);
  }
  return response;
}

export const config = {
  matcher: ['/api/:path*', '/admin', '/admin/:path*', '/payments', '/payments/:path*', '/analytics', '/analytics/:path*', '/feedback', '/feedback/:path*'],
};
