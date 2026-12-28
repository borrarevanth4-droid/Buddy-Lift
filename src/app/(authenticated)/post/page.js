'use client';

import PostJobPage from '@/views/PostJobPage';
import { useRouter } from 'next/navigation';
import { useUser } from '@/components/UserProvider';

export default function PostRoute() {
  const router = useRouter();
  const { user } = useUser();

  return (
    <PostJobPage 
      user={user}
      onJobPosted={() => {
        router.push('/manage');
      }} 
    />
  );
}
