'use client';

import AuthPage from '@/views/AuthPage';
import { useRouter } from 'next/navigation';
import { useUser } from '@/components/UserProvider';
import { useEffect } from 'react';

// Members who haven't finished their profile go straight to onboarding (no detour via the feed).
const needsOnboarding = (user) => user?.role !== 'ADMIN' && !user?.resumeParsed;
const homeFor = (user) => (user?.role === 'ADMIN' ? '/admin' : needsOnboarding(user) ? '/onboarding' : '/feed');

export default function LoginPage() {
  const router = useRouter();
  const { user, fetchUser, isAuthenticated } = useUser();

  // Load the member pages' code while the person types. Not /admin: fetched while signed out, the
  // server answers "go to /login", and the app reused that answer after an admin signed in (an
  // endless loop between /admin and /login).
  useEffect(() => {
    router.prefetch('/feed');
    router.prefetch('/onboarding');
  }, [router]);

  // Already signed in, or just signed in: open the home page as a fresh page load, so nothing the app
  // remembered from before sign-in (or from another account) is reused.
  useEffect(() => {
    if (isAuthenticated && user) window.location.replace(homeFor(user));
  }, [isAuthenticated, user]);

  const handleLogin = async () => {
    const signedIn = await fetchUser({ fresh: true });
    if (!signedIn) throw new Error('Signed in, but your profile could not be loaded. Please try again.');
    window.location.replace(homeFor(signedIn));
  };

  return <AuthPage onLogin={handleLogin} />;
}
