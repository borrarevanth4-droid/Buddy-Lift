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
import { timeoutSignal } from '@/utils/timeoutSignal';

// The last feed shown, kept while the app is open: coming back to the Feed tab shows it at once and
// refreshes it quietly, instead of an empty "loading" screen each time (slow networks especially).
const feedCache = { userId: null, view: null, servedView: null, referrals: null, raw: null };

function FeedSkeleton() {
  return (
    <div className="space-y-4" aria-busy="true" aria-label="Loading jobs">
      <div className="h-7 w-56 rounded-lg bg-black/[0.06] dark:bg-white/[0.07] animate-pulse" />
      <div className="h-11 w-full rounded-full bg-black/[0.05] dark:bg-white/[0.06] animate-pulse" />
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3 sm:gap-4 lg:gap-5">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="rounded-[20px] border border-black/[0.06] dark:border-white/[0.07] p-4 space-y-3">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-black/[0.06] dark:bg-white/[0.08] animate-pulse" />
              <div className="flex-1 space-y-2">
                <div className="h-3 w-1/2 rounded bg-black/[0.06] dark:bg-white/[0.08] animate-pulse" />
                <div className="h-2.5 w-2/3 rounded bg-black/[0.05] dark:bg-white/[0.06] animate-pulse" />
              </div>
            </div>
            <div className="h-4 w-3/4 rounded bg-black/[0.07] dark:bg-white/[0.09] animate-pulse" />
            <div className="h-3 w-full rounded bg-black/[0.05] dark:bg-white/[0.06] animate-pulse" />
            <div className="h-3 w-5/6 rounded bg-black/[0.05] dark:bg-white/[0.06] animate-pulse" />
          </div>
        ))}
      </div>
    </div>
  );
}

export default function FeedRoute() {
  const { user } = useUser();
  const cached = feedCache.userId && feedCache.userId === user?.id && feedCache.referrals ? feedCache : null;
  const [referrals, setReferrals] = useState(cached?.referrals || []);
  const [loading, setLoading] = useState(!cached);
  const [loadFailed, setLoadFailed] = useState(false);
  const [selectedReferral, setSelectedReferral] = useState(null);
  // 'for-you' = jobs sharing a skill with the member (best match first); 'all' = every job, newest first.
  const [view, setView] = useState(cached?.view || 'for-you');
  const [servedView, setServedView] = useState(cached?.servedView || 'for-you');
  const router = useRouter();

  useEffect(() => {
    if (user && user.role === 'ADMIN') {
      router.push('/admin');
    }
  }, [user, router]);

  const fetchReferrals = async () => {
    try {
      const res = await fetch(`${API_BASE_URL}/api/jobs?view=${view}`, { signal: timeoutSignal(20_000) });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      // The server serves 'all' when the member has no skills to match on yet.
      const served = res.headers.get('X-Feed-View') || view;
      setServedView(served);
      const text = await res.text();
      // Same answer as last time: nothing to redraw (the regular refresh mostly ends here).
      if (feedCache.userId === user?.id && feedCache.view === view && feedCache.raw === text) {
        setLoadFailed(false);
        return true;
      }
      {
        const rawJobs = JSON.parse(text);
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
        Object.assign(feedCache, { userId: user?.id ?? null, view, servedView: served, referrals: formattedReferrals, raw: text });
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
  // New referrals appear without a refresh: every minute while the app is open, and right away on
  // coming back to it. (Every 20 s was ~75 requests a second with 1,500 members online.)
  useAutoRefresh(fetchReferrals, 60_000);

  if (loading) return <FeedSkeleton />;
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
