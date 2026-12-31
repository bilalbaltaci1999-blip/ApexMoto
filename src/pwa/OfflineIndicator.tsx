import {WifiOff} from 'lucide-react';
import {useEffect, useState} from 'react';

export function OfflineIndicator() {
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  );

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  if (isOnline) return null;

  return (
    <div
      role="status"
      className="fixed left-3 bottom-3 safe-bottom safe-left z-50 flex items-center gap-2 rounded-lg border border-amber-400/40 bg-[#1a150b]/95 px-3 py-2 text-xs font-medium text-amber-200 pointer-events-none"
    >
      <WifiOff className="w-3.5 h-3.5 shrink-0 text-amber-400" />
      <span>Çevrimdışı mod — önbelleğe alınmış dosyalar kullanılıyor.</span>
    </div>
  );
}
