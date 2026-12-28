'use client';

import { useEffect, useState } from 'react';
import { WifiOff, Wifi } from 'lucide-react';

/**
 * A small banner for bad connections: "offline" while the browser has no network (pages keep
 * showing the last data they loaded), and a short "back online" note when it returns. Pages
 * refresh themselves on reconnect (utils/useAutoRefresh), so nobody has to reload.
 */
export default function NetworkStatus() {
  const [online, setOnline] = useState(true);
  const [showBack, setShowBack] = useState(false);

  useEffect(() => {
    setOnline(navigator.onLine);
    let timer;
    const goOffline = () => { setOnline(false); setShowBack(false); };
    const goOnline = () => {
      setOnline(true);
      setShowBack(true);
      clearTimeout(timer);
      timer = setTimeout(() => setShowBack(false), 3000);
    };
    window.addEventListener('offline', goOffline);
    window.addEventListener('online', goOnline);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('offline', goOffline);
      window.removeEventListener('online', goOnline);
    };
  }, []);

  if (online && !showBack) return null;
  return (
    <div role="status" aria-live="polite"
      className={`fixed top-[max(0.75rem,env(safe-area-inset-top))] left-1/2 -translate-x-1/2 z-[10000] px-4 py-2 rounded-full shadow-lg text-xs font-semibold flex items-center gap-2 max-w-[calc(100vw-2rem)] ${
        online ? 'bg-forest text-white' : 'bg-charcoal text-white'
      }`}>
      {online ? <Wifi size={14} /> : <WifiOff size={14} />}
      <span>{online ? 'Back online. Updating…' : "You're offline. Showing what was last loaded."}</span>
    </div>
  );
}
