import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CameraScreen } from './camera/CameraScreen';
import type { CaptureOutput } from './camera/capture';
import { isCameraSupported, queryCameraPermission } from './camera/useCamera';
import { GalleryScreen } from './gallery/GalleryScreen';
import { deleteCapture, listCaptures, saveCapture, type CaptureItem } from './gallery/store';
import { OnboardingScreen } from './onboarding/OnboardingScreen';
import { ResultScreen } from './result/ResultScreen';
import { Toast } from './ui/Toast';
import { readQueryFlags } from './util/debug';
import { useObjectUrl } from './util/useObjectUrl';

type Screen = 'onboarding' | 'camera' | 'result' | 'gallery';

function makeCaptureId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `zm-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export default function App() {
  const initialFlags = useMemo(() => readQueryFlags(), []);
  const cameraSupported = useMemo(() => isCameraSupported(), []);

  const [screen, setScreen] = useState<Screen>(() => {
    if (initialFlags.demo || initialFlags.autostart) return 'camera';
    return 'onboarding';
  });

  const [demoMode, setDemoMode] = useState<boolean>(
    initialFlags.demo || (initialFlags.autostart && !cameraSupported)
  );
  const [initialDemoSrc, setInitialDemoSrc] = useState<string | null>(null);
  const [debug, setDebug] = useState<boolean>(initialFlags.debug);
  const [permissionDenied, setPermissionDenied] = useState(false);
  const [isRequestingCamera, setIsRequestingCamera] = useState(false);

  const [captures, setCaptures] = useState<CaptureItem[]>([]);
  const [activeItem, setActiveItem] = useState<CaptureItem | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [isOnline, setIsOnline] = useState<boolean>(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback((message: string) => {
    setToast(message);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
      toastTimerRef.current = null;
    }, 2800);
  }, []);

  // Load saved gallery from IndexedDB
  useEffect(() => {
    let cancelled = false;
    void listCaptures().then((items) => {
      if (!cancelled) setCaptures(items);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  // Skip onboarding straight to camera if permission was already granted
  useEffect(() => {
    if (screen !== 'onboarding' || !cameraSupported) return;
    let cancelled = false;
    void queryCameraPermission().then((perm) => {
      if (cancelled) return;
      if (perm === 'granted') {
        setDemoMode(false);
        setScreen('camera');
      } else if (perm === 'denied') {
        setPermissionDenied(true);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [screen, cameraSupported]);

  // Keep mobile theme-color meta synced with active screen surface
  useEffect(() => {
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) {
      meta.setAttribute('content', screen === 'camera' ? '#000000' : '#EAE3D9');
    }
  }, [screen]);

  // Monitor offline/online status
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

  // Revoke object URL created from onboarding photo picker
  useEffect(() => {
    return () => {
      if (initialDemoSrc?.startsWith('blob:')) {
        URL.revokeObjectURL(initialDemoSrc);
      }
    };
  }, [initialDemoSrc]);

  // Object URL for the latest gallery thumbnail on the camera shutter bar
  const latestThumbBlob = captures[0]?.thumbBlob ?? null;
  const lastThumbUrl = useObjectUrl(latestThumbBlob);

  // Request camera permission explicitly on user tap (spec §5.1)
  const handleOpenCameraFromOnboarding = useCallback(async () => {
    if (!cameraSupported) {
      setDemoMode(true);
      setScreen('camera');
      return;
    }

    setIsRequestingCamera(true);
    setPermissionDenied(false);

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' } },
        audio: false,
      });
      // Release probe stream immediately; CameraScreen opens full-res stream on mount
      stream.getTracks().forEach((t) => t.stop());
      setDemoMode(false);
      setScreen('camera');
    } catch (err) {
      const name = err instanceof DOMException ? err.name : '';
      if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
        setPermissionDenied(true);
      } else {
        // Hardware missing or busy: enter camera screen which displays actionable error + photo fallback
        setDemoMode(false);
        setScreen('camera');
      }
    } finally {
      setIsRequestingCamera(false);
    }
  }, [cameraSupported]);

  const handlePickPhotoFromOnboarding = useCallback((file: File) => {
    const url = URL.createObjectURL(file);
    setInitialDemoSrc((prev) => {
      if (prev?.startsWith('blob:')) URL.revokeObjectURL(prev);
      return url;
    });
    setDemoMode(true);
    setScreen('camera');
  }, []);

  const handleTryDemo = useCallback(() => {
    setInitialDemoSrc(null);
    setDemoMode(true);
    setScreen('camera');
  }, []);

  const handleCaptured = useCallback(
    (output: CaptureOutput) => {
      const newItem: CaptureItem = {
        id: makeCaptureId(),
        createdAt: Date.now(),
        aspect: output.aspect,
        box: output.box,
        hasComparison: output.hasComparison,
        fullBlob: output.fullBlob,
        cropBlob: output.cropBlob,
        thumbBlob: output.thumbBlob,
      };

      setActiveItem(newItem);
      setCaptures((prev) => [newItem, ...prev]);
      setScreen('result');

      void saveCapture(newItem).then((res) => {
        if (!res.saved) {
          showToast("Couldn't save to gallery.");
        } else if (res.prunedCount > 0) {
          showToast('Gallery reached 200 photos; oldest removed.');
        }
      });
    },
    [showToast]
  );

  const handleDeleteCapture = useCallback(
    async (id: string) => {
      setCaptures((prev) => prev.filter((item) => item.id !== id));
      if (activeItem?.id === id) {
        setActiveItem(null);
      }
      const ok = await deleteCapture(id);
      if (!ok) {
        showToast('Could not remove photo from storage.');
      }
    },
    [activeItem?.id, showToast]
  );

  return (
    <>
      {screen === 'onboarding' && (
        <OnboardingScreen
          cameraSupported={cameraSupported}
          permissionDenied={permissionDenied}
          isRequesting={isRequestingCamera}
          onOpenCamera={() => void handleOpenCameraFromOnboarding()}
          onPickPhotoFile={handlePickPhotoFromOnboarding}
          onTryDemo={handleTryDemo}
        />
      )}

      {screen === 'camera' && (
        <CameraScreen
          initialDemoMode={demoMode}
          initialDemoSrc={initialDemoSrc}
          debug={debug}
          onToggleDebug={() => setDebug((d) => !d)}
          lastThumbUrl={lastThumbUrl}
          onCaptured={handleCaptured}
          onOpenGallery={() => setScreen('gallery')}
          onToast={showToast}
        />
      )}

      {screen === 'result' && activeItem && (
        <ResultScreen
          item={activeItem}
          onClose={() => setScreen('camera')}
          onOpenGallery={() => setScreen('gallery')}
          onToast={showToast}
        />
      )}

      {screen === 'gallery' && (
        <GalleryScreen
          items={captures}
          onBack={() => setScreen('camera')}
          onSelect={(item) => {
            setActiveItem(item);
            setScreen('result');
          }}
          onDelete={handleDeleteCapture}
        />
      )}

      {!isOnline && (
        <div className="zm-offline-pill" role="status" aria-live="polite">
          Offline — running on-device
        </div>
      )}

      <Toast message={toast} />

      <div className="zm-landscape-guard" role="status" aria-live="polite">
        <p className="zm-landscape-guard__title">Rotate your phone upright</p>
        <p className="zm-landscape-guard__copy">Zoomed is designed for portrait framing.</p>
      </div>
    </>
  );
}
