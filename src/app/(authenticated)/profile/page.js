'use client';

import ProfilePage from '@/views/ProfilePage';
import { useUser } from '@/components/UserProvider';

export default function ProfileRoute() {
  const { user, setUser, fetchUser, handleLogout } = useUser();

  if (!user) return null;

  return (
    <ProfilePage 
      user={user} 
      setUser={setUser}
      onLogout={handleLogout}
      // Admins don't apply to jobs: the page hides resume, skills and referral stats for them.
      isAdmin={user.role === 'ADMIN'}
      onUpdate={async () => {
        await fetchUser({ fresh: true });
      }} 
    />
  );
}
