/**
 * Web app manifest (served at /manifest.webmanifest). "Install app" in Chrome or "Add to Home Screen"
 * on Android and iPhone opens BuddyLift full screen like an app: no address bar or browser buttons.
 */
export default function manifest() {
  return {
    id: '/',
    name: 'BuddyLift — Job Referrals',
    short_name: 'BuddyLift',
    description: 'Invite-only community where professionals share job referrals.',
    start_url: '/?source=app',
    scope: '/',
    display: 'standalone',
    display_override: ['standalone', 'minimal-ui'],
    background_color: '#F5FAFA',
    theme_color: '#F5FAFA',
    categories: ['business', 'productivity'],
    icons: [
      { src: '/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/icon-maskable-192.png', sizes: '192x192', type: 'image/png', purpose: 'maskable' },
      { src: '/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
    shortcuts: [
      { name: 'Feed', url: '/feed', icons: [{ src: '/icon-192.png', sizes: '192x192' }] },
      { name: 'Post a Referral', url: '/post', icons: [{ src: '/icon-192.png', sizes: '192x192' }] },
      { name: 'Activity', url: '/activity', icons: [{ src: '/icon-192.png', sizes: '192x192' }] },
    ],
  };
}
