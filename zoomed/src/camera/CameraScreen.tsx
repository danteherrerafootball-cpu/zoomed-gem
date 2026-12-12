import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ASPECT_ORDER, type AspectId, type Box } from '../scan/types';
import { useScanner, type ScannerSource } from '../scan/useScanner';
import { Button } from '../ui/Button';
import { Icon } from '../ui/Icon';
import { DEMO_SAMPLES } from '../util/debug';
import { vibrateShutter } from '../util/haptics';
import { useWakeLock } from '../util/wakeLock';
import { captureFromImage, captureFromVideo, type CaptureOutput } from './capture';
import { Guidance } from './Guidance';
import { ShutterBar } from './ShutterBar';
import { TopBar } from './TopBar';
import { useCamera } from './useCamera';
import { Viewfinder } from './Viewfinder';
import { ZoomChips } from './ZoomChips';

interface CameraScreenProps {
  initialDemoMode: boolean;
  initialDemoSrc?: string | null;
  debug: boolean;
  onToggleDebug: () => void;
  lastThumbUrl: string | null;
  onCaptured: (output: CaptureOutput) => void;
  onOpenGallery: () => void;
  onToast: (msg: string) => void;
}

export const CameraScreen: React.FC<CameraScreenProps> = ({
  initialDemoMode,
  initialDemoSrc,
  debug,
  onToggleDebug,
  lastThumbUrl,
  onCaptured,
  onOpenGallery,
  onToast,
}) => {
  const [isDemoMode, setIsDemoMode] = useState(initialDemoMode);
  const [demoSrc, setDemoSrc] = useState<string>(initialDemoSrc || DEMO_SAMPLES[0].src);
  const [demoDims, setDemoDims] = useState<{ width: number; height: number }>({
    width: 3,
    height: 4,
  });
  const [customObjectUrl, setCustomObjectUrl] = useState<string | null>(null);
  const [isDragOver, setIsDragOver] = useState(false);

  const [aspect, setAspect] = useState<AspectId>('3:4');
  const [showGrid, setShowGrid] = useState(false);
  const [scanEnabled, setScanEnabled] = useState(false);
  const [isFlashing, setIsFlashing] = useState(false);
  const [isCapturing, setIsCapturing] = useState(false);
  const [showAbout, setShowAbout] = useState(false);

  const demoImgRef = useRef<HTMLImageElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const renderedBoxRef = useRef<Box | null>(null);

  const camera = useCamera(!isDemoMode);
  useWakeLock(true);

  // Clean up any user-picked object URL when replaced or unmounted
  useEffect(() => {
    return () => {
      if (customObjectUrl) {
        URL.revokeObjectURL(customObjectUrl);
      }
    };
  }, [customObjectUrl]);

  // If live camera becomes unavailable on desktop, allow instant switch to photo/demo
  const isMirrored = !isDemoMode && camera.facingMode === 'user';

  const getSource = useCallback((): ScannerSource | null => {
    if (isDemoMode) {
      const img = demoImgRef.current;
      if (!img || !img.complete || img.naturalWidth <= 0) return null;
      return {
        kind: 'image',
        element: img,
        width: img.naturalWidth,
        height: img.naturalHeight,
        mirrored: false,
      };
    }
    const video = camera.videoRef.current;
    if (!video || video.videoWidth <= 0 || video.videoHeight <= 0) return null;
    return {
      kind: 'video',
      element: video,
      width: video.videoWidth,
      height: video.videoHeight,
      mirrored: isMirrored,
    };
  }, [isDemoMode, camera.videoRef, isMirrored]);

  const scanner = useScanner({
    enabled: scanEnabled && (isDemoMode || camera.status === 'ready'),
    aspect,
    debug,
    availableZooms: isDemoMode ? [] : camera.zoomCaps.chips,
    getSource,
  });

  const handleLoadFile = useCallback(
    (file: File) => {
      if (!file.type.startsWith('image/')) {
        onToast('Please choose an image file.');
        return;
      }
      const nextUrl = URL.createObjectURL(file);
      setCustomObjectUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return nextUrl;
      });
      setDemoSrc(nextUrl);
      setIsDemoMode(true);
      scanner.resetScan();
    },
    [onToast, scanner]
  );

  const handlePickPhoto = useCallback(() => {
    fileInputRef.current?.click();
  }, []);

  const handleCycleAspect = useCallback(() => {
    setAspect((prev) => {
      const idx = ASPECT_ORDER.indexOf(prev);
      return ASPECT_ORDER[(idx + 1) % ASPECT_ORDER.length];
    });
  }, []);

  const handleToggleScan = useCallback(() => {
    setScanEnabled((prev) => !prev);
  }, []);

  const handleShutter = useCallback(async () => {
    if (isCapturing) return;
    setIsCapturing(true);
    vibrateShutter();
    setIsFlashing(true);
    window.setTimeout(() => setIsFlashing(false), 80);

    try {
      const activeBox = scanEnabled
        ? renderedBoxRef.current ?? scanner.latestResultRef.current?.box ?? null
        : null;

      let output: CaptureOutput;
      if (isDemoMode) {
        const img = demoImgRef.current;
        if (!img) throw new Error('No image loaded');
        output = await captureFromImage(img, activeBox, aspect);
      } else {
        const video = camera.videoRef.current;
        if (!video) throw new Error('Camera not ready');
        output = await captureFromVideo(
          video,
          camera.trackRef.current,
          activeBox,
          aspect,
          isMirrored
        );
      }

      if (output.lowResWarning) {
        onToast('Zoom in less for sharper photos.');
      }
      onCaptured(output);
    } catch {
      onToast('Could not capture photo. Try again.');
    } finally {
      setIsCapturing(false);
    }
  }, [
    isCapturing,
    scanEnabled,
    scanner.latestResultRef,
    isDemoMode,
    aspect,
    camera.videoRef,
    camera.trackRef,
    isMirrored,
    onToast,
    onCaptured,
  ]);

  const aspectRatio = isDemoMode
    ? demoDims.width / Math.max(1, demoDims.height)
    : camera.dimensions
      ? camera.dimensions.width / Math.max(1, camera.dimensions.height)
      : 3 / 4;

  const canShoot = isDemoMode || camera.status === 'ready';

  let statusOverlay: React.ReactNode = null;
  if (!isDemoMode && camera.status !== 'ready') {
    if (camera.status === 'starting' || camera.status === 'resuming' || camera.status === 'idle') {
      statusOverlay = (
        <div className="cam-status-overlay">
          <p className="cam-status-overlay__title">
            {camera.status === 'resuming' ? 'Resuming…' : 'Opening camera…'}
          </p>
        </div>
      );
    } else if (camera.status === 'denied') {
      statusOverlay = (
        <div className="cam-status-overlay">
          <p className="cam-status-overlay__title">Camera access is blocked</p>
          <p className="cam-status-overlay__copy">
            In Chrome, tap the lock icon in the address bar → Permissions → Camera → Allow.
          </p>
          <div className="cam-status-overlay__actions">
            <Button variant="primary" onClick={() => void camera.start()}>
              Try again
            </Button>
            <Button variant="dark-chip" onClick={handlePickPhoto}>
              Pick a photo instead
            </Button>
          </div>
        </div>
      );
    } else if (camera.status === 'busy') {
      statusOverlay = (
        <div className="cam-status-overlay">
          <p className="cam-status-overlay__title">Camera unavailable</p>
          <p className="cam-status-overlay__copy">
            Another app may be using your camera.
          </p>
          <div className="cam-status-overlay__actions">
            <Button variant="primary" onClick={() => void camera.start()}>
              Try again
            </Button>
            <Button
              variant="dark-chip"
              onClick={() => {
                setIsDemoMode(true);
              }}
            >
              Try sample photos
            </Button>
          </div>
        </div>
      );
    } else {
      statusOverlay = (
        <div className="cam-status-overlay">
          <p className="cam-status-overlay__title">No camera detected</p>
          <p className="cam-status-overlay__copy">
            {camera.errorMessage ?? 'Pick any photo from your device to try Zoomed.'}
          </p>
          <div className="cam-status-overlay__actions">
            <Button variant="primary" onClick={handlePickPhoto}>
              Pick a photo
            </Button>
            <Button variant="dark-chip" onClick={() => setIsDemoMode(true)}>
              Try sample photos
            </Button>
          </div>
        </div>
      );
    }
  }

  return (
    <main
      className={`cam-screen ${isDragOver ? 'is-drag-over' : ''}`}
      data-screen="camera"
      data-scan={scanEnabled ? 'on' : 'off'}
      data-ready={scanner.isReady ? 'true' : 'false'}
      onDragOver={(e) => {
        e.preventDefault();
        setIsDragOver(true);
      }}
      onDragLeave={() => setIsDragOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setIsDragOver(false);
        const file = e.dataTransfer.files?.[0];
        if (file) handleLoadFile(file);
      }}
    >
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        className="sr-only"
        tabIndex={-1}
        aria-hidden="true"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) handleLoadFile(file);
          e.target.value = '';
        }}
      />

      <TopBar
        aspect={aspect}
        onCycleAspect={handleCycleAspect}
        showGrid={showGrid}
        onToggleGrid={() => setShowGrid((g) => !g)}
        debug={debug}
        onToggleDebug={onToggleDebug}
        isDemoMode={isDemoMode}
        onFlipCamera={() => void camera.flip()}
        onPickPhoto={handlePickPhoto}
        onToggleDemoMode={() => {
          scanner.resetScan();
          setIsDemoMode((d) => !d);
        }}
        onOpenAbout={() => setShowAbout(true)}
      />

      <Viewfinder
        videoRef={camera.videoRef}
        demoImgRef={demoImgRef}
        isDemoMode={isDemoMode}
        demoImageSrc={demoSrc}
        onDemoImageLoad={(w, h) => {
          setDemoDims({ width: w, height: h });
          scanner.resetScan();
        }}
        aspectRatio={aspectRatio}
        mirrored={isMirrored}
        showGrid={showGrid}
        scanEnabled={scanEnabled}
        isSweeping={scanner.isSweeping}
        isReady={scanner.isReady}
        readyPulseCount={scanner.readyPulseCount}
        isFlashing={isFlashing}
        debug={debug}
        fps={scanner.fps}
        latestResultRef={scanner.latestResultRef}
        springInTimestampRef={scanner.springInTimestampRef}
        renderedBoxRef={renderedBoxRef}
        statusOverlay={statusOverlay}
      />

      <div className="cam-controls">
        <Guidance
          text={scanner.workerUnavailable ? 'Scan unavailable' : scanner.guidanceText}
          isReady={scanner.isReady}
          scanEnabled={scanEnabled}
        />

        {isDemoMode ? (
          <div className="cam-demo-strip" role="group" aria-label="Demo photos">
            {DEMO_SAMPLES.map((sample) => {
              const selected = demoSrc === sample.src;
              return (
                <button
                  key={sample.id}
                  type="button"
                  className={`cam-zoom-chip ${selected ? 'is-selected' : ''}`}
                  onClick={() => {
                    setDemoSrc(sample.src);
                    scanner.resetScan();
                  }}
                  aria-pressed={selected}
                >
                  {sample.label}
                </button>
              );
            })}
            <button
              type="button"
              className="cam-zoom-chip"
              onClick={handlePickPhoto}
            >
              Upload
            </button>
          </div>
        ) : (
          <ZoomChips
            chips={camera.zoomCaps.chips}
            activeZoom={camera.zoom}
            suggestedZoom={scanEnabled ? scanner.suggestedZoom : null}
            onSelectZoom={(z) => void camera.setZoom(z)}
          />
        )}

        <ShutterBar
          lastThumbUrl={lastThumbUrl}
          scanEnabled={scanEnabled}
          canShoot={canShoot}
          isCapturing={isCapturing}
          onOpenGallery={onOpenGallery}
          onShutter={() => void handleShutter()}
          onToggleScan={handleToggleScan}
        />
      </div>

      {isDragOver && (
        <div className="cam-drop-banner" aria-hidden="true">
          Drop any photo to scan
        </div>
      )}

      {showAbout && (
        <div
          className="zm-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="about-zoomed-title"
          onClick={() => setShowAbout(false)}
        >
          <div className="zm-modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="zm-modal-head">
              <h2 id="about-zoomed-title" className="zm-modal-title">
                Zoomed <Icon name="sparkle" size={16} className="zm-wordmark-sparkle" />
              </h2>
              <button
                type="button"
                className="zm-icon-plain"
                onClick={() => setShowAbout(false)}
                aria-label="Close about dialog"
              >
                <Icon name="close" size={20} />
              </button>
            </div>
            <p className="zm-modal-body">
              <strong>What you see. What Zoomed sees.</strong>
            </p>
            <p className="zm-modal-body">
              Zoomed analyses the live frame entirely on your device using colour contrast, edge density,
              and composition balance to find the strongest shot hiding inside your scene.
            </p>
            <p className="zm-modal-body zm-modal-muted">
              100% private. No accounts, no tracking, and your photos never leave your phone.
            </p>
            <Button variant="primary" fullWidth onClick={() => setShowAbout(false)}>
              Back to camera
            </Button>
          </div>
        </div>
      )}
    </main>
  );
};
