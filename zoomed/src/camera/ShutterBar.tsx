import React from 'react';
import { Icon } from '../ui/Icon';
import { vibrateTap } from '../util/haptics';

interface ShutterBarProps {
  lastThumbUrl: string | null;
  scanEnabled: boolean;
  canShoot: boolean;
  isCapturing: boolean;
  onOpenGallery: () => void;
  onShutter: () => void;
  onToggleScan: () => void;
}

export const ShutterBar: React.FC<ShutterBarProps> = ({
  lastThumbUrl,
  scanEnabled,
  canShoot,
  isCapturing,
  onOpenGallery,
  onShutter,
  onToggleScan,
}) => {
  return (
    <div className="cam-shutter-bar">
      <button
        type="button"
        className="cam-thumb-btn"
        onClick={() => {
          vibrateTap();
          onOpenGallery();
        }}
        aria-label="Open gallery"
      >
        {lastThumbUrl ? (
          <img
            src={lastThumbUrl}
            alt="Last captured frame"
            className="cam-thumb-btn__img"
          />
        ) : (
          <span className="cam-thumb-btn__empty" aria-hidden="true" />
        )}
      </button>

      <button
        type="button"
        className={`cam-shutter-btn ${isCapturing ? 'is-capturing' : ''}`}
        onClick={onShutter}
        disabled={!canShoot || isCapturing}
        aria-label="Take photo"
      >
        <span className="cam-shutter-btn__inner" />
      </button>

      <button
        type="button"
        className={`cam-scan-btn ${scanEnabled ? 'is-on' : ''}`}
        onClick={() => {
          vibrateTap();
          onToggleScan();
        }}
        aria-pressed={scanEnabled}
        aria-label={scanEnabled ? 'Turn Scan off' : 'Turn Scan on'}
      >
        <Icon name="sparkle" size={24} />
      </button>
    </div>
  );
};
