'use client';

import { useState, useEffect } from 'react';
import ManageJobsPage from '@/views/ManageJobsPage';
import API_BASE_URL from '@/utils/apiConfig';
import useAutoRefresh from '@/utils/useAutoRefresh';
import LoadError from '@/components/LoadError';
import { timeoutSignal } from '@/utils/timeoutSignal';

export default function ManageRoute() {
  const [myJobs, setMyJobs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [loadedOnce, setLoadedOnce] = useState(false);

  const fetchJobs = async () => {
    try {
      const res = await fetch(`${API_BASE_URL}/api/jobs/mine`, { signal: timeoutSignal(20_000) });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      setMyJobs(await res.json());
      setLoadFailed(false);
      setLoadedOnce(true);
    } catch (e) {
      setLoadFailed(true);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchJobs();
  }, []);
  useAutoRefresh(fetchJobs, 30_000);

  if (loading) return <div className="p-8 text-center text-charcoal-muted dark:text-dk-text-muted">Loading your jobs...</div>;
  if (loadFailed && !loadedOnce) return <LoadError what="your jobs" onRetry={() => { setLoading(true); fetchJobs(); }} />;

  return (
    <ManageJobsPage 
      jobs={myJobs} 
      onRefresh={fetchJobs} 
    />
  );
}
