import React from 'react';
import type { Box, ScanResult } from '../scan/types';
import { FrameOverlay } from './FrameOverlay';

interface ViewfinderProps {
  videoRef: React.RefObject<HTMLVideoElement | null>;
  demoImgRef: React.RefObject<HTMLImageElement | null>;
  isDemoMode: boolean;
  demoImageSrc: string;
  onDemoImageLoad: (w: number, h: number) => void;
  aspectRatio: number;
  mirrored: boolean;
  showGrid: boolean;
  scanEnabled: boolean;
  isSweeping: boolean;
  isReady: boolean;
  readyPulseCount: number;
  isFlashing: boolean;
  debug: boolean;
  fps: number;
  latestResultRef: React.MutableRefObject<ScanResult | null>;
  springInTimestampRef: React.MutableRefObject<number>;
  renderedBoxRef: React.MutableRefObject<Box | null>;
  statusOverlay: React.ReactNode;
}

export const Viewfinder: React.FC<ViewfinderProps> = ({
  videoRef,
  demoImgRef,
  isDemoMode,
  demoImageSrc,
  onDemoImageLoad,
  aspectRatio,
  mirrored,
  showGrid,
  scanEnabled,
  isSweeping,
  isReady,
  readyPulseCount,
  isFlashing,
  debug,
  fps,
  latestResultRef,
  springInTimestampRef,
  renderedBoxRef,
  statusOverlay,
}) => {
  return (
    <div className="cam-viewfinder-stage">
      <div
        className="cam-viewfinder"
        style={{ aspectRatio: `${aspectRatio}` }}
        data-testid="viewfinder"
      >
        {isDemoMode ? (
          <img
            ref={demoImgRef}
            src={demoImageSrc}
            alt="Sample scene in viewfinder"
            className="cam-media"
            crossOrigin="anonymous"
            onLoad={(e) => {
              const img = e.currentTarget;
              if (img.naturalWidth > 0 && img.naturalHeight > 0) {
                onDemoImageLoad(img.naturalWidth, img.naturalHeight);
              }
            }}
          />
        ) : (
          <video
            ref={videoRef}
            autoPlay
            playsInline
            muted
            className={`cam-media ${mirrored ? 'is-mirrored' : ''}`}
          />
        )}

        {showGrid && (
          <div className="cam-grid" aria-hidden="true">
            <span className="cam-grid__v cam-grid__v--1" />
            <span className="cam-grid__v cam-grid__v--2" />
            <span className="cam-grid__h cam-grid__h--1" />
            <span className="cam-grid__h cam-grid__h--2" />
          </div>
        )}

        <FrameOverlay
          scanEnabled={scanEnabled}
          isSweeping={isSweeping}
          isReady={isReady}
          readyPulseCount={readyPulseCount}
          debug={debug}
          fps={fps}
          latestResultRef={latestResultRef}
          springInTimestampRef={springInTimestampRef}
          renderedBoxRef={renderedBoxRef}
        />

        {isSweeping && <div className="cam-sweep" aria-hidden="true" />}
        {isFlashing && <div className="cam-flash" aria-hidden="true" />}

        {statusOverlay}
      </div>
    </div>
  );
};
