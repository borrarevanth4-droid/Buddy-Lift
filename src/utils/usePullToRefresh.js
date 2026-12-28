'use client';

import { useEffect, useRef, useState } from 'react';

const THRESHOLD = 70; // px of (damped) pull that triggers a refresh
const MAX_PULL = 110;
const MIN_SPIN_MS = 600; // keep the spinner visible long enough to notice

/**
 * Pull-to-refresh like social apps: at the top of the page, drag down and release to refresh.
 * Touch only (phones/tablets); desktop uses `refresh()` from a button.
 *
 * @param {() => Promise<any>} onRefresh
 * @param {boolean} enabled  turn off while a modal or panel is open
 * @returns {{ pull: number, refreshing: boolean, ready: boolean, refresh: () => Promise<any> }}
 */
export default function usePullToRefresh(onRefresh, enabled = true) {
  const [pull, setPull] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const startY = useRef(null);
  const pullRef = useRef(0);
  const busy = useRef(false);
  const callback = useRef(onRefresh);
  callback.current = onRefresh;

  const run = async () => {
    if (busy.current) return undefined;
    busy.current = true;
    setRefreshing(true);
    try {
      const [result] = await Promise.all([callback.current(), new Promise((r) => setTimeout(r, MIN_SPIN_MS))]);
      return result;
    } finally {
      busy.current = false;
      setRefreshing(false);
      setPull(0);
    }
  };

  useEffect(() => {
    if (!enabled) return undefined;
    // Stop the browser's own pull-to-refresh (a full page reload on Android Chrome) on this page.
    const html = document.documentElement;
    const previous = html.style.overscrollBehaviorY;
    html.style.overscrollBehaviorY = 'contain';

    const reset = () => {
      pullRef.current = 0;
      setPull(0);
    };
    const onStart = (e) => {
      startY.current = !busy.current && e.touches.length === 1 && window.scrollY <= 0 ? e.touches[0].clientY : null;
    };
    const onMove = (e) => {
      if (startY.current === null) return;
      const dy = e.touches[0].clientY - startY.current;
      if (dy <= 0 || window.scrollY > 0) {
        if (pullRef.current) reset();
        return;
      }
      const distance = Math.min(MAX_PULL, dy * 0.5); // resistance, like native apps
      pullRef.current = distance;
      setPull(distance);
      if (e.cancelable) e.preventDefault(); // don't scroll the page while pulling
    };
    const onEnd = () => {
      if (startY.current === null) return;
      startY.current = null;
      const distance = pullRef.current;
      if (distance >= THRESHOLD) {
        pullRef.current = 0;
        setPull(THRESHOLD);
        run();
      } else {
        reset();
      }
    };

    window.addEventListener('touchstart', onStart, { passive: true });
    window.addEventListener('touchmove', onMove, { passive: false });
    window.addEventListener('touchend', onEnd);
    window.addEventListener('touchcancel', onEnd);
    return () => {
      window.removeEventListener('touchstart', onStart);
      window.removeEventListener('touchmove', onMove);
      window.removeEventListener('touchend', onEnd);
      window.removeEventListener('touchcancel', onEnd);
      html.style.overscrollBehaviorY = previous;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled]);

  return { pull, refreshing, ready: pull >= THRESHOLD, refresh: run };
}
