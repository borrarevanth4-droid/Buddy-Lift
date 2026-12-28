'use client';

import OnboardingPage from '@/views/OnboardingPage';
import { useUser } from '@/components/UserProvider';
import { useRouter } from 'next/navigation';
import { useEffect, useRef } from 'react';

const needsOnboarding = (user) => !user.resumeParsed && user.role !== 'ADMIN';

export default function OnboardingRoute() {
  const { user, fetchUser } = useUser();
  const router = useRouter();

  // Decide once, when the page opens. Saving the profile (the resume step) already marks it complete on
  // the server, and the user is re-fetched in the background (every minute and when the window regains
  // focus). Re-checking on every refresh sent people to the feed in the middle of the skills step.
  const startedHere = useRef(null);
  if (user && startedHere.current === null) startedHere.current = needsOnboarding(user);

  useEffect(() => {
    if (user && startedHere.current === false) router.replace('/feed');
  }, [user, router]);

  if (!user || !startedHere.current) return null;

  return (
    <OnboardingPage
      user={user}
      onComplete={async () => {
        await fetchUser({ fresh: true });
        router.push('/feed');
      }}
    />
  );
}
