/** @type {import('next').NextConfig} */

const isDev = process.env.NODE_ENV !== 'production';

// What the pages may load. Next.js and Framer Motion inject inline scripts/styles, hence
// 'unsafe-inline'; everything else is limited to the services the app really uses:
// Razorpay (payments), jsdelivr (Tesseract OCR worker + language data on Post a Job).
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'${isDev ? " 'unsafe-eval'" : ''} blob: https://*.razorpay.com https://cdn.jsdelivr.net`,
  "worker-src 'self' blob: https://cdn.jsdelivr.net",
  "style-src 'self' 'unsafe-inline'",
  "font-src 'self' data:",
  "img-src 'self' data: blob: https:",
  "connect-src 'self' https://*.razorpay.com https://cdn.jsdelivr.net https://tessdata.projectnaptha.com",
  "frame-src 'self' blob: https://*.razorpay.com",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  ...(isDev ? [] : ['upgrade-insecure-requests']),
].join('; ');

const securityHeaders = [
  { key: 'Content-Security-Policy', value: csp },
  { key: 'X-Frame-Options', value: 'DENY' }, // no clickjacking via iframes
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=(self "https://checkout.razorpay.com" "https://api.razorpay.com")' },
  ...(isDev ? [] : [{ key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains' }]),
];

const nextConfig = {
  reactStrictMode: true,
  output: 'standalone',
  poweredByHeader: false, // don't advertise the framework
  async headers() {
    return [
      { source: '/:path*', headers: securityHeaders },
      // Private data must never be cached by browsers or shared proxies.
      { source: '/api/:path*', headers: [{ key: 'Cache-Control', value: 'no-store' }] },
      // The app's service worker and offline page: always checked for a newer version.
      { source: '/sw.js', headers: [{ key: 'Cache-Control', value: 'no-cache' }] },
      { source: '/offline.html', headers: [{ key: 'Cache-Control', value: 'no-cache' }] },
    ];
  },
};

module.exports = nextConfig;
