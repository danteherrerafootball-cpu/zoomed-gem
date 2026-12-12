import React from 'react';

interface GuidanceProps {
  text: string;
  isReady: boolean;
  scanEnabled: boolean;
}

export const Guidance: React.FC<GuidanceProps> = ({ text, isReady, scanEnabled }) => {
  return (
    <div className="cam-guidance" aria-live="polite" aria-atomic="true">
      {scanEnabled && text ? (
        <p className={`cam-guidance__text ${isReady ? 'is-ready' : ''}`}>{text}</p>
      ) : (
        <span className="cam-guidance__spacer" aria-hidden="true">
          &nbsp;
        </span>
      )}
    </div>
  );
};
