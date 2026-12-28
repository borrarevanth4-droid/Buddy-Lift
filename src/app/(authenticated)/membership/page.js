'use client';

import { useEffect } from 'react';
import MembershipPage from '@/views/MembershipPage';
import { useUser } from '@/components/UserProvider';
import { useRouter } from 'next/navigation';
import { canGoBack } from '@/utils/navHistory';

export default function MembershipRoute() {
  const { user } = useUser();
  const router = useRouter();
  const isAdmin = user?.role === 'ADMIN';
  // Active with no end date: nothing to pay or renew (payments are switched off, or a legacy free
  // year that hasn't started), so there is no membership page to show.
  const nothingToShow = Boolean(user && user.membershipActive && !user.membershipExpiry);

  // Admins don't need a membership.
  useEffect(() => {
    if (isAdmin) router.replace('/admin');
    else if (nothingToShow) router.replace(user.resumeParsed ? '/feed' : '/onboarding');
  }, [isAdmin, nothingToShow, user, router]);

  if (!user || isAdmin || nothingToShow) return null;

  return (
    <MembershipPage
      onDone={(fresh) => {
        const u = fresh || user;
        if (!u.membershipActive) return;
        router.replace(u.resumeParsed ? '/feed' : '/onboarding');
      }}
      // Back: to the page they came from (usually Profile), else Home.
      onBack={() => {
        if (!user.membershipActive) return;
        if (user.resumeParsed && canGoBack()) router.back();
        else router.replace(user.resumeParsed ? '/feed' : '/onboarding');
      }}
    />
  );
}
