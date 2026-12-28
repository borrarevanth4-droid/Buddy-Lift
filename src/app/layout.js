import './globals.css';
import { Inter, Outfit } from 'next/font/google';

// Fonts are downloaded at build time and served from this site: no request to Google on page load,
// no render-blocking stylesheet and no layout shift when they arrive.
const inter = Inter({ subsets: ['latin'], display: 'swap', variable: '--font-inter' });
const outfit = Outfit({ subsets: ['latin'], display: 'swap', variable: '--font-outfit', weight: ['500', '600', '700', '800', '900'] });

export const metadata = {
  title: 'BuddyLift — Your Inner Circle for Job Referrals',
  description: 'BuddyLift — An exclusive, invite-only community where professionals share internal job referrals. Get referred by real people, not algorithms.',
  applicationName: 'BuddyLift',
  // Added to the home screen (iPhone/Android) or installed from Chrome: opens full screen like an app.
  appleWebApp: { capable: true, title: 'BuddyLift', statusBarStyle: 'default' },
  formatDetection: { telephone: false, email: false, address: false },
  other: { 'apple-mobile-web-app-capable': 'yes' },
};

export const viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#F5FAFA' },
    { media: '(prefers-color-scheme: dark)', color: '#0A0A0B' },
  ],
};

import UserProvider from '@/components/UserProvider';
import DialogProvider from '@/components/DialogProvider';
import MotionProvider from '@/components/MotionProvider';
import ServiceWorker from '@/components/ServiceWorker';

export default function RootLayout({ children }) {
  return (
    <html lang="en" className={`${inter.variable} ${outfit.variable}`}>
      <head>
        <link rel="icon" type="image/svg+xml" href="/favicon.svg" />
        <link rel="apple-touch-icon" href="/apple-touch-icon.png" />
        {/* Razorpay Checkout is loaded only on the membership page (views/MembershipPage.jsx), not here. */}
      </head>
      <body>
        <MotionProvider>
          <DialogProvider>
            <UserProvider>
              {children}
            </UserProvider>
          </DialogProvider>
        </MotionProvider>
        <ServiceWorker />
      </body>
    </html>
  );
}