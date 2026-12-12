import React from 'react';
import { vibrateTap } from '../util/haptics';

interface ZoomChipsProps {
  chips: number[];
  activeZoom: number;
  suggestedZoom: number | null;
  onSelectZoom: (z: number) => void;
}

export const ZoomChips: React.FC<ZoomChipsProps> = ({
  chips,
  activeZoom,
  suggestedZoom,
  onSelectZoom,
}) => {
  if (chips.length <= 1) return null;

  return (
    <div className="cam-zoom-row" role="group" aria-label="Camera zoom">
      {chips.map((z) => {
        const isSelected = Math.abs(activeZoom - z) < 0.25;
        const isRecommended = suggestedZoom !== null && Math.abs(suggestedZoom - z) < 0.1 && !isSelected;
        return (
          <button
            key={z}
            type="button"
            className={`cam-zoom-chip ${isSelected ? 'is-selected' : ''} ${
              isRecommended ? 'is-recommended' : ''
            }`}
            onClick={() => {
              vibrateTap();
              onSelectZoom(z);
            }}
            aria-pressed={isSelected}
            aria-label={`Zoom ${z}x${isRecommended ? ' (recommended)' : ''}`}
          >
            {z}x
          </button>
        );
      })}
    </div>
  );
};
