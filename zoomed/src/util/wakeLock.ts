import { useEffect } from 'react';

interface WakeLockSentinelLike {
  release: () => Promise<void>;
}

/**
 * Request a Screen Wake Lock while `active` is true and re-acquire when returning
 * from a background tab. Silently ignores unsupported browsers or failures.
 */
export function useWakeLock(active: boolean): void {
  useEffect(() => {
    if (!active) return;
    if (typeof navigator === 'undefined' || !('wakeLock' in navigator)) return;

    let sentinel: WakeLockSentinelLike | null = null;
    let cancelled = false;

    const acquire = async () => {
      if (cancelled || document.visibilityState !== 'visible') return;
      try {
        const wl = (navigator as unknown as {
          wakeLock?: { request: (type: 'screen') => Promise<WakeLockSentinelLike> };
        }).wakeLock;
        if (wl) {
          sentinel = await wl.request('screen');
        }
      } catch {
        // Ignore permission/battery-saver rejections
      }
    };

    const release = async () => {
      if (sentinel) {
        try {
          await sentinel.release();
        } catch {
          // Ignore
        }
        sentinel = null;
      }
    };

    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        void acquire();
      } else {
        void release();
      }
    };

    void acquire();
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', onVisibility);
      void release();
    };
  }, [active]);
}
