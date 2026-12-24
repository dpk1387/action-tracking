import React, { useEffect, useState } from 'react';
import { WifiOff, Wifi } from 'lucide-react';

export function useOnlineStatus() {
  const [isOnline, setIsOnline] = useState(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  return isOnline;
}

export default function OfflineBanner() {
  const isOnline = useOnlineStatus();
  const [showBackOnline, setShowBackOnline] = useState(false);
  const [wasOffline, setWasOffline] = useState(false);

  useEffect(() => {
    if (!isOnline) {
      setWasOffline(true);
      setShowBackOnline(false);
    } else if (wasOffline) {
      setShowBackOnline(true);
      const t = setTimeout(() => setShowBackOnline(false), 3000);
      return () => clearTimeout(t);
    }
  }, [isOnline, wasOffline]);

  if (isOnline && !showBackOnline) return null;

  return (
    <div
      className={`fixed bottom-4 left-4 z-50 flex items-center gap-2 rounded-xl border px-3 py-1.5 text-xs font-semibold shadow-xl backdrop-blur-sm transition-all ${
        isOnline
          ? 'border-emerald-500/50 bg-emerald-950/90 text-emerald-200'
          : 'border-amber-500/50 bg-amber-950/90 text-amber-200'
      }`}
      role="status"
    >
      {isOnline ? (
        <>
          <Wifi size={13} className="text-emerald-400" />
          Back online — syncing saved data
        </>
      ) : (
        <>
          <WifiOff size={13} className="text-amber-400 animate-pulse" />
          Offline mode — Tracker, Director, Bots &amp; Bankroll keep working
        </>
      )}
    </div>
  );
}
