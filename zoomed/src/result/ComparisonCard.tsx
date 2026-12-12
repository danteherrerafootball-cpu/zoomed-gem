import React from 'react';
import type { Box } from '../scan/types';

interface ComparisonCardProps {
  fullUrl: string;
  cropUrl: string;
  box: Box;
  onPreviewOriginal: () => void;
  onPreviewFramed: () => void;
}

export const ComparisonCard: React.FC<ComparisonCardProps> = ({
  fullUrl,
  cropUrl,
  box,
  onPreviewOriginal,
  onPreviewFramed,
}) => {
  const leftPct = `${(box.cx - box.bw / 2) * 100}%`;
  const topPct = `${(box.cy - box.bh / 2) * 100}%`;
  const widthPct = `${box.bw * 100}%`;
  const heightPct = `${box.bh * 100}%`;

  return (
    <div className="res-comparison" data-testid="comparison-card">
      {/* Main full photo ("what you see") */}
      <figure className="res-full-figure">
        <button
          type="button"
          className="res-full-frame"
          onClick={onPreviewOriginal}
          aria-label="Inspect full original photo"
        >
          <img src={fullUrl} alt="Full scene as you saw it" className="res-full-img" />
          <span
            className="res-yellow-rect"
            style={{
              left: leftPct,
              top: topPct,
              width: widthPct,
              height: heightPct,
            }}
            aria-hidden="true"
          />
        </button>
        <figcaption className="res-caption res-caption--left">what you see</figcaption>
      </figure>

      {/* Hand-drawn curved ink arrow */}
      <svg
        className="res-arrow"
        viewBox="0 0 120 96"
        fill="none"
        aria-hidden="true"
      >
        <path
          className="res-arrow__path"
          d="M16 10 C 48 16, 62 48, 38 72 C 30 80, 48 86, 98 78"
          stroke="currentColor"
          strokeWidth="2.1"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          className="res-arrow__head"
          d="M88 70 L 101 77.5 L 89 87"
          stroke="currentColor"
          strokeWidth="2.1"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>

      {/* Tilted polaroid overlapping lower-right ("what Zoomed sees.") */}
      <figure className="res-polaroid-wrap">
        <button
          type="button"
          className="res-polaroid"
          onClick={onPreviewFramed}
          aria-label="Inspect cropped framed photo"
        >
          <span className="res-polaroid__photo-wrap">
            <img
              src={cropUrl}
              alt="Cropped composition found by Zoomed"
              className="res-polaroid__img"
            />
          </span>
          <span className="res-polaroid__caption">what Zoomed sees.</span>
        </button>
      </figure>
    </div>
  );
};
