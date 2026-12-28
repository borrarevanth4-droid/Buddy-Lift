'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import FeedPage from '@/views/FeedPage';
import JobDetailPanel from '@/components/JobDetailPanel';
import { useUser } from '@/components/UserProvider';
import API_BASE_URL from '@/utils/apiConfig';
import useAutoRefresh from '@/utils/useAutoRefresh';
import LoadError from '@/components/LoadError';
import { AnimatePresence } from 'framer-motion';
import { initialsAvatar } from '@/utils/avatar';

export default function FeedRoute() {
  const { user } = useUser();
  const [referrals, setReferrals] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [selectedReferral, setSelectedReferral] = useState(null);
  // 'for-you' = jobs sharing a skill with the member (best match first); 'all' = every job, newest first.
  const [view, setView] = useState('for-you');
  const [servedView, setServedView] = useState('for-you');
  const router = useRouter();

  useEffect(() => {
    if (user && user.role === 'ADMIN') {
      router.push('/admin');
    }
  }, [user, router]);

  const fetchReferrals = async () => {
    try {
      const res = await fetch(`${API_BASE_URL}/api/jobs?view=${view}`, { signal: AbortSignal.timeout(20_000) });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      // The server serves 'all' when the member has no skills to match on yet.
      setServedView(res.headers.get('X-Feed-View') || view);
      {
        const rawJobs = await res.json();
        const formattedReferrals = rawJobs.map(job => {
          const d = new Date(job.createdAt);
          const diff = (Date.now() - d.getTime()) / 1000;
          let postedAgo = 'Just now';
          if (diff >= 86400) postedAgo = Math.floor(diff/86400) + 'd ago';
          else if (diff >= 3600) postedAgo = Math.floor(diff/3600) + 'h ago';
          else if (diff >= 60) postedAgo = Math.floor(diff/60) + 'm ago';
          
          return {
            id: job.id,
            referrer: {
              name: job.postedBy?.fullName || 'Anonymous',
              avatar: job.postedBy?.avatarUrl || initialsAvatar(job.postedBy?.fullName),
              designation: job.postedBy?.designation || 'Member',
              company: job.postedBy?.currentCompany || '',
              linkedIn: job.postedBy?.linkedinUrl || ''
            },
            job: {
              ...job,
              title: job.title,
              company: job.companyName,
              location: job.location || 'Remote',
              locationType: job.workType === 'REMOTE' ? 'Remote' : job.workType === 'HYBRID' ? 'Hybrid' : 'Onsite',
              experience: job.experienceRange || 'Any experience',
              postedAgo,
              // Scored on the server for this member; matchInsight comes with it.
              // null when the member's profile has no skills to compare yet.
              matchPercentage: typeof job.matchScore === 'number' ? job.matchScore : null,
              matchInsight: job.matchInsight || null,
              snippet: job.jobDescription || '',
              fullDescription: job.jobDescription || '',
              tags: Array.isArray(job.tags) ? job.tags : [],
              salary: job.salaryRange || 'Not disclosed',
              referralType: job.referralType
            }
          };
        });
        setReferrals(formattedReferrals);
        setLoadFailed(false);
      }
      return true;
    } catch (e) {
      // Keep showing the last referrals; only the very first load shows the retry screen.
      setLoadFailed(true);
      return false;
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchReferrals();
  }, [view]);
  useAutoRefresh(fetchReferrals, 20_000); // new referrals appear without a refresh

  if (loading) return <div className="p-8 text-center text-charcoal-muted dark:text-dk-text-muted">Loading feed...</div>;
  if (loadFailed && referrals.length === 0) return <LoadError what="referrals" onRetry={() => { setLoading(true); fetchReferrals(); }} />;

  return (
    <>
      <FeedPage 
        referrals={referrals} 
        onCardClick={setSelectedReferral} 
        userName={user?.name} 
        user={user} 
        view={view}
        servedView={servedView}
        onViewChange={setView}
        onRefresh={fetchReferrals}
        pullEnabled={!selectedReferral}
      />
      <AnimatePresence>
        {selectedReferral && (
          <JobDetailPanel 
            referral={selectedReferral}
            onClose={() => setSelectedReferral(null)}
            onApplySuccess={fetchReferrals}
            onStatusChange={fetchReferrals}
          />
        )}
      </AnimatePresence>
    </>
  );
}
