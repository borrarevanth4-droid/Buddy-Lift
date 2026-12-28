'use client';

import { useState, useEffect } from 'react';
import ActivityPage from '@/views/ActivityPage';
import API_BASE_URL from '@/utils/apiConfig';
import useAutoRefresh from '@/utils/useAutoRefresh';
import LoadError from '@/components/LoadError';
import { timeoutSignal } from '@/utils/timeoutSignal';

export default function ActivityRoute() {
  const [outgoing, setOutgoing] = useState([]);
  const [incoming, setIncoming] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [loadedOnce, setLoadedOnce] = useState(false);

  const fetchActivity = async () => {
    try {
      const opts = { signal: timeoutSignal(20_000) };
      const [oRes, iRes] = await Promise.all([
        fetch(`${API_BASE_URL}/api/applications/outgoing`, opts),
        fetch(`${API_BASE_URL}/api/applications/incoming`, opts)
      ]);
      if (!oRes.ok || !iRes.ok) throw new Error('load failed');
      setOutgoing(await oRes.json());
      setIncoming(await iRes.json());
      setLoadFailed(false);
      setLoadedOnce(true);
    } catch (e) {
      setLoadFailed(true); // keep showing what was loaded before
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchActivity();
  }, []);
  useAutoRefresh(fetchActivity, 30_000); // new applications and status changes appear live

  if (loading) return <div className="p-8 text-center text-charcoal-muted dark:text-dk-text-muted">Loading activity...</div>;
  if (loadFailed && !loadedOnce) return <LoadError what="your activity" onRetry={() => { setLoading(true); fetchActivity(); }} />;

  return (
    <ActivityPage 
      outgoing={outgoing} 
      incoming={incoming} 
      onRefresh={fetchActivity} 
    />
  );
}
