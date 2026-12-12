import { useCallback, useEffect, useRef, useState } from 'react';
import { vibrateReady } from '../util/haptics';
import { SCAN_CONFIG } from './config';
import { computeGuidance } from './guidance';
import type {
  AspectId,
  Box,
  GuidanceResult,
  ScanResult,
  WorkerScanRequest,
  WorkerScanResponse,
} from './types';

export interface ScannerSource {
  kind: 'video' | 'image';
  element: HTMLVideoElement | HTMLImageElement | null;
  width: number;
  height: number;
  mirrored?: boolean;
}

export interface UseScannerOptions {
  enabled: boolean;
  aspect: AspectId;
  debug: boolean;
  availableZooms: number[];
  getSource: () => ScannerSource | null;
}

export interface ScannerState {
  isSweeping: boolean;
  isReady: boolean;
  readyPulseCount: number;
  guidanceText: string;
  suggestedZoom: number | null;
  workerUnavailable: boolean;
  fps: number;
  /** Mutable ref holding latest target box & debug info for 60fps canvas rendering without React re-renders */
  latestResultRef: React.MutableRefObject<ScanResult | null>;
  springInTimestampRef: React.MutableRefObject<number>;
  resetScan: () => void;
}

const SWEEP_MS = 600;
const READY_HOLD_MS = 400;
const GUIDANCE_DEBOUNCE_MS = 350;

export function useScanner({
  enabled,
  aspect,
  debug,
  availableZooms,
  getSource,
}: UseScannerOptions): ScannerState {
  const [isSweeping, setIsSweeping] = useState(false);
  const [isReady, setIsReady] = useState(false);
  const [readyPulseCount, setReadyPulseCount] = useState(0);
  const [guidanceText, setGuidanceText] = useState('');
  const [suggestedZoom, setSuggestedZoom] = useState<number | null>(null);
  const [workerUnavailable, setWorkerUnavailable] = useState(false);
  const [fps, setFps] = useState(0);

  const workerRef = useRef<Worker | null>(null);
  const busyRef = useRef(false);
  const reqIdRef = useRef(0);
  const crashCountRef = useRef(0);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const ctxRef = useRef<CanvasRenderingContext2D | null>(null);

  const latestResultRef = useRef<ScanResult | null>(null);
  const springInTimestampRef = useRef(0);
  const sweepEndRef = useRef(0);

  const readySinceRef = useRef<number | null>(null);
  const wasReadyRef = useRef(false);
  const lastGuidanceChangeRef = useRef(0);
  const lastGuidanceTextRef = useRef('');
  const scanTimestampsRef = useRef<number[]>([]);
  const resetNextRef = useRef(false);

  // Refs for latest options inside callbacks
  const aspectRef = useRef(aspect);
  aspectRef.current = aspect;
  const debugRef = useRef(debug);
  debugRef.current = debug;
  const zoomsRef = useRef(availableZooms);
  zoomsRef.current = availableZooms;
  const getSourceRef = useRef(getSource);
  getSourceRef.current = getSource;

  const applyGuidance = useCallback((box: Box | null, found: boolean) => {
    const now = performance.now();
    const guidance: GuidanceResult = computeGuidance(found ? box : null, zoomsRef.current);

    // Ready hold hysteresis (400 ms continuously within 6% of centre)
    if (found && guidance.isReady) {
      if (readySinceRef.current === null) {
        readySinceRef.current = now;
      }
      if (now - readySinceRef.current >= READY_HOLD_MS) {
        if (!wasReadyRef.current) {
          wasReadyRef.current = true;
          setIsReady(true);
          setReadyPulseCount((c) => c + 1);
          vibrateReady();
        }
      }
    } else {
      readySinceRef.current = null;
      if (wasReadyRef.current) {
        wasReadyRef.current = false;
        setIsReady(false);
      }
    }

    const displayText =
      found && guidance.isReady && !wasReadyRef.current
        ? 'Hold steady…'
        : guidance.text;

    if (
      displayText !== lastGuidanceTextRef.current &&
      (lastGuidanceTextRef.current === '' ||
        now - lastGuidanceChangeRef.current >= GUIDANCE_DEBOUNCE_MS)
    ) {
      lastGuidanceTextRef.current = displayText;
      lastGuidanceChangeRef.current = now;
      setGuidanceText(displayText);
    }

    setSuggestedZoom(found ? guidance.suggestedZoom : null);
  }, []);

  const spawnWorker = useCallback(() => {
    if (workerRef.current) {
      workerRef.current.terminate();
      workerRef.current = null;
    }
    try {
      const worker = new Worker(new URL('./worker.ts', import.meta.url), {
        type: 'module',
      });

      worker.onmessage = (event: MessageEvent<WorkerScanResponse>) => {
        busyRef.current = false;
        const msg = event.data;
        if (!msg || msg.type !== 'result') return;

        // Track scan FPS over rolling 2s window
        const now = performance.now();
        const stamps = scanTimestampsRef.current;
        stamps.push(now);
        while (stamps.length > 0 && now - stamps[0] > 2000) {
          stamps.shift();
        }
        if (stamps.length >= 2) {
          const dt = (stamps[stamps.length - 1] - stamps[0]) / 1000;
          if (dt > 0.1) {
            setFps(Math.round(((stamps.length - 1) / dt) * 10) / 10);
          }
        }

        const prevHadBox = Boolean(latestResultRef.current?.found && latestResultRef.current?.box);
        latestResultRef.current = msg.result;

        if ((msg.springIn || (!prevHadBox && msg.result.found)) && now >= sweepEndRef.current - 50) {
          springInTimestampRef.current = now;
        }

        if (now >= sweepEndRef.current) {
          applyGuidance(msg.result.box, msg.result.found);
        }
      };

      worker.onerror = () => {
        busyRef.current = false;
        worker.terminate();
        workerRef.current = null;
        crashCountRef.current += 1;
        if (crashCountRef.current <= 1) {
          // Restart the worker once per spec §11
          spawnWorker();
        } else {
          setWorkerUnavailable(true);
          setGuidanceText('Scan unavailable');
        }
      };

      workerRef.current = worker;
      setWorkerUnavailable(false);
    } catch {
      setWorkerUnavailable(true);
      setGuidanceText('Scan unavailable');
    }
  }, [applyGuidance]);

  const resetScan = useCallback(() => {
    resetNextRef.current = true;
    latestResultRef.current = null;
    readySinceRef.current = null;
    wasReadyRef.current = false;
    lastGuidanceTextRef.current = '';
    setIsReady(false);
    setSuggestedZoom(null);
    if (workerRef.current) {
      workerRef.current.postMessage({ type: 'reset' });
    }
  }, []);

  // Reset smoothing when aspect ratio changes
  useEffect(() => {
    if (enabled) {
      resetNextRef.current = true;
      readySinceRef.current = null;
      wasReadyRef.current = false;
      setIsReady(false);
    }
  }, [aspect, enabled]);

  useEffect(() => {
    if (!enabled) {
      setIsSweeping(false);
      setIsReady(false);
      setGuidanceText('');
      setSuggestedZoom(null);
      setFps(0);
      latestResultRef.current = null;
      readySinceRef.current = null;
      wasReadyRef.current = false;
      lastGuidanceTextRef.current = '';
      scanTimestampsRef.current = [];
      busyRef.current = false;
      if (workerRef.current) {
        workerRef.current.postMessage({ type: 'reset' });
      }
      return;
    }

    if (!workerRef.current && !workerUnavailable) {
      spawnWorker();
    }

    // Play 600ms scan sweep when turning Scan ON
    const startTime = performance.now();
    sweepEndRef.current = startTime + SWEEP_MS;
    setIsSweeping(true);
    setGuidanceText('');
    lastGuidanceTextRef.current = '';
    resetNextRef.current = true;

    const sweepTimer = window.setTimeout(() => {
      setIsSweeping(false);
      springInTimestampRef.current = performance.now();
      const latest = latestResultRef.current;
      if (latest) {
        applyGuidance(latest.box, latest.found);
      }
    }, SWEEP_MS);

    const tick = () => {
      const worker = workerRef.current;
      if (!worker || busyRef.current) return;

      const src = getSourceRef.current();
      if (!src || !src.element || src.width <= 0 || src.height <= 0) return;

      if (src.kind === 'video') {
        const video = src.element as HTMLVideoElement;
        if (video.readyState < 2 || video.videoWidth === 0 || video.videoHeight === 0) return;
      }

      const shortSide = SCAN_CONFIG.shortSidePx;
      let targetW: number;
      let targetH: number;
      if (src.width <= src.height) {
        targetW = shortSide;
        targetH = Math.max(16, Math.round((src.height / src.width) * shortSide));
      } else {
        targetH = shortSide;
        targetW = Math.max(16, Math.round((src.width / src.height) * shortSide));
      }

      if (!canvasRef.current) {
        canvasRef.current = document.createElement('canvas');
      }
      const canvas = canvasRef.current;
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
        ctxRef.current = canvas.getContext('2d', { willReadFrequently: true });
      }
      const ctx = ctxRef.current;
      if (!ctx) return;

      ctx.save();
      if (src.mirrored) {
        ctx.translate(targetW, 0);
        ctx.scale(-1, 1);
      }
      ctx.drawImage(src.element, 0, 0, targetW, targetH);
      ctx.restore();

      const imageData = ctx.getImageData(0, 0, targetW, targetH);
      const buffer = imageData.data.buffer;

      busyRef.current = true;
      const id = ++reqIdRef.current;
      const req: WorkerScanRequest = {
        type: 'scan',
        id,
        buffer,
        width: targetW,
        height: targetH,
        aspect: aspectRef.current,
        includeSaliency: debugRef.current,
        resetSmoothing: resetNextRef.current,
      };
      resetNextRef.current = false;
      worker.postMessage(req, [buffer]);
    };

    // Kick off immediately so result is ready right when sweep completes
    tick();
    const interval = window.setInterval(tick, SCAN_CONFIG.scanIntervalMs);

    return () => {
      window.clearTimeout(sweepTimer);
      window.clearInterval(interval);
    };
  }, [enabled, workerUnavailable, spawnWorker, applyGuidance]);

  // Clean up worker on unmount
  useEffect(() => {
    return () => {
      if (workerRef.current) {
        workerRef.current.terminate();
        workerRef.current = null;
      }
    };
  }, []);

  return {
    isSweeping,
    isReady,
    readyPulseCount,
    guidanceText,
    suggestedZoom,
    workerUnavailable,
    fps,
    latestResultRef,
    springInTimestampRef,
    resetScan,
  };
}
