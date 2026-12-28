'use client';

import { useEffect, useRef } from 'react';

/**
 * Keeps a page's data fresh without a manual refresh: calls `load` every `intervalMs` while the tab
 * is visible, and right away when the person comes back to the tab, the window regains focus, or the
 * connection returns. Hidden tabs don't poll, which keeps server and database use low.
 * Overlapping calls are skipped, so a slow request never stacks up.
 */
export default function useAutoRefresh(load, intervalMs = 30_000) {
  const loadRef = useRef(load);
  loadRef.current = load;

  useEffect(() => {
    let running = false;
    let startedAt = 0;
    let lastRun = Date.now();

    // On 2G or with Data Saver on, refresh a third as often to save data.
    const conn = navigator.connection;
    const slow = !!conn && (conn.saveData || /(^|-)2g$/.test(conn.effectiveType || ''));
    const every = slow ? intervalMs * 3 : intervalMs;

    const run = async () => {
      if (document.visibilityState !== 'visible' || !navigator.onLine) return;
      // A request stuck for over 30 s (a bad connection) no longer blocks future refreshes.
      if (running && Date.now() - startedAt < 30_000) return;
      running = true;
      startedAt = Date.now();
      lastRun = startedAt;
      try {
        await loadRef.current();
      } catch {
        // The page keeps showing its last data; the next tick tries again.
      } finally {
        running = false;
      }
    };

    // Coming back to the tab: refresh if the data is more than a few seconds old.
    const onReturn = () => {
      if (Date.now() - lastRun > 5_000) run();
    };

    const timer = setInterval(run, every);
    document.addEventListener('visibilitychange', onReturn);
    window.addEventListener('focus', onReturn);
    window.addEventListener('online', run);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onReturn);
      window.removeEventListener('focus', onReturn);
      window.removeEventListener('online', run);
    };
  }, [intervalMs]);
}
