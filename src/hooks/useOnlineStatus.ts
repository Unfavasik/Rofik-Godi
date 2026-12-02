import { useEffect, useState } from 'react';

export function useOnlineStatus(): boolean {
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine !== false : true,
  );

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const syncOnlineStatus = () => {
      setIsOnline(typeof navigator !== 'undefined' ? navigator.onLine !== false : true);
    };

    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    window.addEventListener('focus', syncOnlineStatus);
    document.addEventListener('visibilitychange', syncOnlineStatus);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('focus', syncOnlineStatus);
      document.removeEventListener('visibilitychange', syncOnlineStatus);
    };
  }, []);

  return isOnline;
}
