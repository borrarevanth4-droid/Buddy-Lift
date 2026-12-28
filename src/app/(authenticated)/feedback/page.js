'use client';

import AdminFeedbackPage from '@/views/AdminFeedbackPage';
import { useUser } from '@/components/UserProvider';
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';

export default function FeedbackRoute() {
  const { user } = useUser();
  const router = useRouter();

  useEffect(() => {
    if (user && user.role !== 'ADMIN') {
      router.push('/feed');
    }
  }, [user, router]);

  if (!user || user.role !== 'ADMIN') return null;

  return <AdminFeedbackPage />;
}
