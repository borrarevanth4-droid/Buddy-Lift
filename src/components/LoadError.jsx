'use client';

import { RefreshCw, WifiOff } from 'lucide-react';

/** Shown when a page's first load fails (slow or no connection), with a retry button. */
export default function LoadError({ onRetry, what = 'this page' }) {
  return (
    <div className="py-16 px-6 flex flex-col items-center text-center gap-3 text-charcoal-muted dark:text-dk-text-muted">
      <WifiOff size={28} />
      <p className="text-sm max-w-xs">
        We couldn&apos;t load {what}. Your connection may be slow or offline.
      </p>
      <button onClick={onRetry}
        className="mt-1 min-h-[44px] px-5 rounded-xl gradient-forest text-white text-sm font-semibold flex items-center gap-2 shadow-sm">
        <RefreshCw size={15} /> Try again
      </button>
    </div>
  );
}
