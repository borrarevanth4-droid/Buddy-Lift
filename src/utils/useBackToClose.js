'use client';

import { useEffect, useRef } from 'react';

/**
 * The phone's Back button (or a back swipe) closes an open pop-up instead of leaving the page,
 * like in apps. While `open`, one extra history entry is added; Back removes it and calls
 * `onClose`. Closing the pop-up any other way (X, backdrop, Save) removes that entry again, so
 * the history stays as it was. If the pop-up closes because a link opened another page, nothing
 * is undone: the extra entry is no longer the current one.
 *
 * Steps work the same way: pass the step as `key`. While `open`, Back calls `onClose` (go one
 * step back) and, if the page is still past its first step, the entry is added again for the next
 * Back. Moving between steps any other way keeps the one entry.
 *
 * @param {boolean} open
 * @param {() => void} onClose
 * @param {unknown} [key] re-arm after each Back while this changes (a step number)
 */
export default function useBackToClose(open, onClose, key) {
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  // Removing the entry waits a moment: React may undo and redo this effect at once (Strict Mode,
  // in development), and the pop-up must then keep its entry instead of being closed by it.
  const leaving = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    let marker;
    if (leaving.current) {
      clearTimeout(leaving.current.timer);
      marker = leaving.current.marker;
      leaving.current = null;
    } else {
      marker = `bl-popup-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      // Keep the router's own state on the entry; only add a marker.
      window.history.pushState({ ...(window.history.state || {}), blPopup: marker }, '');
    }
    let popped = false;
    const onPop = () => {
      if (window.history.state?.blPopup === marker) return; // moved forward onto it again
      popped = true;
      closeRef.current?.();
    };
    window.addEventListener('popstate', onPop);
    return () => {
      window.removeEventListener('popstate', onPop);
      if (popped) return;
      const timer = setTimeout(() => {
        leaving.current = null;
        if (window.history.state?.blPopup === marker) window.history.back();
      }, 0);
      leaving.current = { marker, timer };
    };
  }, [open, key]);
}
