'use client';

import { usePathname, useRouter } from 'next/navigation';
import { useUser } from '@/components/UserProvider';
import Sidebar from '@/components/Sidebar';
import BottomNav from '@/components/BottomNav';
import FeedbackModal from '@/components/FeedbackModal';
import ContactModal from '@/components/ContactModal';
import { useState, useEffect } from 'react';
import { preload } from 'react-dom';
import Logo from '@/components/Logo';
import ThemeToggle from '@/components/ThemeToggle';
import BackButton from '@/components/BackButton';
import MobileTopBar from '@/components/MobileTopBar';

// The data each page asks for first. Requested from the page's HTML <head> (rel=preload), in
// parallel with the app's JavaScript, instead of after it has loaded and run: on 3G that saves
// one to two seconds before content shows. The page's own fetch() picks up the preloaded answer.
// Same-origin and sent with the sign-in cookie, like the page's fetch.
const FIRST_DATA = {
  '/feed': ['/api/jobs?view=for-you'],
  '/activity': ['/api/applications/outgoing', '/api/applications/incoming'],
  '/manage': ['/api/jobs/mine'],
};

// Member pages an admin has no use for (they have Admin, Payments, Analytics, Messages, Profile).
const MEMBER_ONLY = ['/feed', '/activity', '/post', '/manage', '/onboarding', '/membership'];

export default function AuthenticatedLayout({ children }) {
  const pathname = usePathname();
  preload('/api/users/me', { as: 'fetch', crossOrigin: 'anonymous' });
  for (const href of FIRST_DATA[pathname] || []) preload(href, { as: 'fetch', crossOrigin: 'anonymous' });
  const { user, handleLogout } = useUser();
  const router = useRouter();
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const [contactOpen, setContactOpen] = useState(false);

  // A member who hasn't finished their profile only ever sees onboarding: render nothing (not the
  // feed) while moving there, so the home page doesn't flash first.
  // Without an active membership (never paid, or expired) a member only sees /membership. The API
  // refuses them too (402 MEMBERSHIP_REQUIRED), so this is about the screen, not the security.
  const mustPay = Boolean(user && user.role !== 'ADMIN' && !user.membershipActive && pathname !== '/membership');
  const mustOnboard = Boolean(!mustPay && user && !user.resumeParsed && user.role !== 'ADMIN' && pathname !== '/onboarding' && pathname !== '/membership');
  // Admins have their own pages. Opening buddylift.in (which goes to /feed), an old bookmark, or a tab
  // left on a member page sends them to the dashboard instead of the member feed.
  const adminOnMemberPage = Boolean(user && user.role === 'ADMIN' && MEMBER_ONLY.some((p) => pathname === p || pathname.startsWith(`${p}/`)));

  useEffect(() => {
    if (mustPay) router.replace('/membership');
    else if (mustOnboard) router.replace('/onboarding');
    else if (adminOnMemberPage) window.location.replace('/admin'); // a fresh load, never a remembered answer
  }, [mustPay, mustOnboard, adminOnMemberPage, router]);

  // Load every tab's page code in the background once signed in, so switching tabs doesn't wait for it.
  const ready = Boolean(user && !mustPay && !mustOnboard);
  const role = user?.role;
  useEffect(() => {
    if (!ready) return;
    const hrefs = role === 'ADMIN' ? ['/admin', '/payments', '/analytics', '/feedback', '/profile'] : ['/feed', '/activity', '/post', '/manage', '/profile'];
    const idle = window.requestIdleCallback || ((fn) => setTimeout(fn, 300));
    idle(() => hrefs.forEach(href => router.prefetch(href)));
  }, [ready, role, router]);

  if (!user || mustPay || mustOnboard || adminOnMemberPage) return null;

  const isAdmin = user.role === 'ADMIN';

  const navItems = isAdmin
    ? [
      { id: 'admin', label: 'Admin Dashboard', shortLabel: 'Admin', icon: 'Shield', href: '/admin' },
      { id: 'payments', label: 'Payments & Coupons', shortLabel: 'Payments', icon: 'CreditCard', href: '/payments' },
      { id: 'analytics', label: 'Analytics', icon: 'BarChart3', href: '/analytics' },
      { id: 'feedback', label: 'Messages', icon: 'MessageSquare', href: '/feedback' },
      { id: 'profile', label: 'Profile', icon: 'User', href: '/profile' },
    ]
    : [
      { id: 'feed', label: 'Feed', icon: 'Home', href: '/feed' },
      { id: 'activity', label: 'Activity', icon: 'Activity', href: '/activity' },
      { id: 'post', label: 'Post a Referral', shortLabel: 'Post', icon: 'PlusCircle', href: '/post' },
      { id: 'manage', label: 'Manage Referrals', shortLabel: 'Manage', icon: 'Briefcase', href: '/manage' },
      { id: 'profile', label: 'Profile', icon: 'User', href: '/profile' },
    ];

  const activeTab = pathname.split('/')[1] || 'feed';
  // Home is the first tab; every other page gets an iPhone-style Back.
  const home = isAdmin ? '/admin' : '/feed';
  const showBack = pathname !== home;

  const handleTabChange = (tabId) => {
    const item = navItems.find(i => i.id === tabId);
    if (item && item.href) {
      // From inside a page's steps or a pop-up, the tab takes the place of that extra Back entry,
      // so the next Back doesn't land on a leftover copy of the page.
      if (window.history.state?.blPopup) router.replace(item.href);
      else router.push(item.href);
    }
  };

  // The BuddyLift logo goes home (the feed; the dashboard for admins). Already there: back to the top.
  const goHome = () => {
    if (pathname === home) { window.scrollTo({ top: 0, behavior: 'smooth' }); return; }
    if (window.history.state?.blPopup) router.replace(home);
    else router.push(home);
  };

  if (pathname === '/onboarding' || pathname === '/membership') {
    return <>{children}</>;
  }

  return (
    <div className="flex min-h-dvh">
      {/* Desktop Sidebar */}
      <Sidebar 
        items={navItems} 
        activeTab={activeTab} 
        onTabChange={handleTabChange} 
        onLogoClick={goHome}
        user={user} 
        onLogout={handleLogout} 
        onFeedbackClick={() => setFeedbackOpen(true)} 
        onContactClick={() => setContactOpen(true)}
      />

      {/* Main Content */}
      <main className="flex-1 min-w-0">
        <div className="max-w-7xl mx-auto px-4 lg:px-8 pt-0 lg:pt-10 pb-safe">
          {/* Phone top bar: Back, logo, light/dark, profile picture (computers have these in the sidebar).
              Part of the page: no background of its own, scrolls away with it. */}
          <MobileTopBar>
            <div className="flex items-center gap-2.5 min-w-0">
              {showBack && <BackButton home={home} />}
              <h1 className="min-w-0">
                <button type="button" onClick={goHome} aria-label="BuddyLift home" className="block rounded-lg active:scale-95 transition-transform">
                  <Logo className="h-8" />
                </button>
              </h1>
            </div>
            <div className="flex items-center gap-2.5">
              <ThemeToggle />
              <img src={user.avatar} alt={user.name}
                className="w-9 h-9 rounded-full ring-2 ring-forest/10 cursor-pointer bg-cream-dark dark:bg-dk-surface"
                onClick={() => router.push('/profile')} />
            </div>
          </MobileTopBar>

          {/* Computers: Back sits above the page (phones have it in the header row) */}
          {showBack && <div className="hidden lg:block mb-3"><BackButton home={home} /></div>}

          {children}
        </div>
      </main>

      <BottomNav 
        items={navItems} 
        activeTab={activeTab} 
        onTabChange={handleTabChange} 
      />

      <FeedbackModal isOpen={feedbackOpen} onClose={() => setFeedbackOpen(false)} />
      <ContactModal isOpen={contactOpen} onClose={() => setContactOpen(false)} user={user} />
    </div>
  );
}
