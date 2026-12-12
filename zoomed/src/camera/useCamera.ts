import { useCallback, useEffect, useRef, useState } from 'react';

export type CameraStatus =
  | 'idle'
  | 'starting'
  | 'resuming'
  | 'ready'
  | 'denied'
  | 'unavailable'
  | 'busy'
  | 'error';

export type FacingMode = 'environment' | 'user';

export interface ZoomCapabilities {
  supported: boolean;
  min: number;
  max: number;
  step: number;
  chips: number[];
}

const DEFAULT_ZOOM_CAPS: ZoomCapabilities = {
  supported: false,
  min: 1,
  max: 1,
  step: 0.1,
  chips: [],
};

const CANDIDATE_ZOOM_CHIPS = [1, 2, 3, 5];

export function isCameraSupported(): boolean {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return false;
  if (!window.isSecureContext) return false;
  return Boolean(navigator.mediaDevices && typeof navigator.mediaDevices.getUserMedia === 'function');
}

export async function queryCameraPermission(): Promise<'granted' | 'denied' | 'prompt' | 'unknown'> {
  try {
    if (typeof navigator === 'undefined' || !navigator.permissions?.query) return 'unknown';
    const status = await navigator.permissions.query({
      name: 'camera' as PermissionName,
    });
    if (status.state === 'granted' || status.state === 'denied' || status.state === 'prompt') {
      return status.state;
    }
    return 'unknown';
  } catch {
    return 'unknown';
  }
}

export interface UseCameraResult {
  videoRef: React.RefObject<HTMLVideoElement | null>;
  trackRef: React.RefObject<MediaStreamTrack | null>;
  status: CameraStatus;
  errorMessage: string | null;
  facingMode: FacingMode;
  dimensions: { width: number; height: number } | null;
  zoomCaps: ZoomCapabilities;
  zoom: number;
  start: (facing?: FacingMode) => Promise<boolean>;
  stop: () => void;
  flip: () => Promise<void>;
  setZoom: (value: number) => Promise<void>;
}

export function useCamera(active: boolean): UseCameraResult {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const trackRef = useRef<MediaStreamTrack | null>(null);

  const [status, setStatus] = useState<CameraStatus>('idle');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [facingMode, setFacingMode] = useState<FacingMode>('environment');
  const [dimensions, setDimensions] = useState<{ width: number; height: number } | null>(null);
  const [zoomCaps, setZoomCaps] = useState<ZoomCapabilities>(DEFAULT_ZOOM_CAPS);
  const [zoom, setZoomState] = useState<number>(1);

  const facingRef = useRef<FacingMode>(facingMode);
  facingRef.current = facingMode;
  const activeRef = useRef(active);
  activeRef.current = active;
  const startSeqRef = useRef(0);

  const stop = useCallback(() => {
    startSeqRef.current += 1;
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        try {
          track.stop();
        } catch {
          // Ignore
        }
      }
      streamRef.current = null;
    }
    trackRef.current = null;
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  const start = useCallback(
    async (requestedFacing?: FacingMode, isResume = false): Promise<boolean> => {
      const targetFacing = requestedFacing ?? facingRef.current;
      setFacingMode(targetFacing);
      facingRef.current = targetFacing;

      if (!isCameraSupported()) {
        setStatus('unavailable');
        setErrorMessage(
          window.isSecureContext
            ? 'No camera was found on this device.'
            : 'Camera access requires HTTPS. Open Zoomed over a secure link, or pick a photo instead.'
        );
        return false;
      }

      stop();
      const seq = ++startSeqRef.current;
      setStatus(isResume ? 'resuming' : 'starting');
      setErrorMessage(null);

      try {
        const constraints: MediaStreamConstraints = {
          video: {
            facingMode: { ideal: targetFacing },
            width: { ideal: 4032 },
            height: { ideal: 3024 },
          },
          audio: false,
        };

        const stream = await navigator.mediaDevices.getUserMedia(constraints);

        if (seq !== startSeqRef.current || !activeRef.current) {
          stream.getTracks().forEach((t) => t.stop());
          return false;
        }

        streamRef.current = stream;
        const track = stream.getVideoTracks()[0] ?? null;
        trackRef.current = track;

        // Inspect real zoom capabilities
        if (track && typeof track.getCapabilities === 'function') {
          const caps = track.getCapabilities() as MediaTrackCapabilities & {
            zoom?: { min?: number; max?: number; step?: number };
          };
          if (
            caps.zoom &&
            typeof caps.zoom.min === 'number' &&
            typeof caps.zoom.max === 'number' &&
            caps.zoom.max > caps.zoom.min
          ) {
            const min = caps.zoom.min;
            const max = caps.zoom.max;
            const step = caps.zoom.step ?? 0.1;
            const chips = CANDIDATE_ZOOM_CHIPS.filter((z) => z >= min - 0.01 && z <= max + 0.01);
            const supported = chips.length > 1;
            setZoomCaps({ supported, min, max, step, chips });
            const settings = track.getSettings() as MediaTrackSettings & { zoom?: number };
            setZoomState(typeof settings.zoom === 'number' ? settings.zoom : chips[0] ?? 1);
          } else {
            setZoomCaps(DEFAULT_ZOOM_CAPS);
            setZoomState(1);
          }
        } else {
          setZoomCaps(DEFAULT_ZOOM_CAPS);
          setZoomState(1);
        }

        const video = videoRef.current;
        if (video) {
          video.srcObject = stream;
          video.muted = true;
          video.playsInline = true;

          await new Promise<void>((resolve) => {
            const onMeta = () => {
              video.removeEventListener('loadedmetadata', onMeta);
              resolve();
            };
            if (video.readyState >= 1 && video.videoWidth > 0) {
              resolve();
            } else {
              video.addEventListener('loadedmetadata', onMeta, { once: true });
            }
          });

          if (seq !== startSeqRef.current) return false;

          try {
            await video.play();
          } catch {
            // Autoplay fallback
          }

          if (video.videoWidth > 0 && video.videoHeight > 0) {
            setDimensions({ width: video.videoWidth, height: video.videoHeight });
          }
        }

        setStatus('ready');
        return true;
      } catch (err) {
        if (seq !== startSeqRef.current) return false;
        const name = err instanceof DOMException ? err.name : '';
        if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
          setStatus('denied');
          setErrorMessage('Camera permission was denied.');
        } else if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
          setStatus('unavailable');
          setErrorMessage('No camera was found on this device.');
        } else if (name === 'NotReadableError' || name === 'TrackStartError') {
          setStatus('busy');
          setErrorMessage('Another app may be using your camera.');
        } else {
          setStatus('error');
          setErrorMessage('Could not start the camera. Please try again.');
        }
        return false;
      }
    },
    [stop]
  );

  const flip = useCallback(async () => {
    const next: FacingMode = facingRef.current === 'environment' ? 'user' : 'environment';
    await start(next, false);
  }, [start]);

  const setZoom = useCallback(
    async (value: number) => {
      const track = trackRef.current;
      if (!track || !zoomCaps.supported) return;
      const clamped = Math.max(zoomCaps.min, Math.min(zoomCaps.max, value));
      try {
        await track.applyConstraints({
          advanced: [{ zoom: clamped } as MediaTrackConstraintSet],
        });
        setZoomState(clamped);
      } catch {
        // Device rejected constraint; leave previous value
      }
    },
    [zoomCaps]
  );

  // Manage camera lifecycle based on `active` and `visibilitychange`
  useEffect(() => {
    if (!active) {
      stop();
      setStatus('idle');
      return;
    }

    void start(facingRef.current, false);

    const onVisibilityChange = () => {
      if (!activeRef.current) return;
      if (document.visibilityState === 'hidden') {
        stop();
        setStatus('resuming');
      } else if (document.visibilityState === 'visible') {
        void start(facingRef.current, true);
      }
    };

    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange);
      stop();
    };
  }, [active, start, stop]);

  return {
    videoRef,
    trackRef,
    status,
    errorMessage,
    facingMode,
    dimensions,
    zoomCaps,
    zoom,
    start,
    stop,
    flip,
    setZoom,
  };
}
