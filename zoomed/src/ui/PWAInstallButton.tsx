import React, { useState } from 'react';
import { usePWAInstall } from '../util/usePWAInstall';
import { Icon } from './Icon';

interface PWAInstallButtonProps {
  surface?: 'paper' | 'dark';
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ surface = 'paper' }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        className={`zm-install-btn zm-install-btn--${surface}`}
      >
        <Icon name="install" size={16} />
        <span>Install app</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className={`zm-install-btn zm-install-btn--${surface}`}
        >
          <Icon name="install" size={16} />
          <span>Add to Home Screen</span>
        </button>

        {showIOSGuide && (
          <div
            className="zm-modal-backdrop"
            role="dialog"
            aria-modal="true"
            aria-labelledby="ios-install-title"
          >
            <div className="zm-modal-card">
              <h3 id="ios-install-title" className="zm-modal-title">
                Install Zoomed on iPhone
              </h3>
              <p className="zm-modal-body">
                1. Tap the <strong>Share</strong> button in Safari&apos;s toolbar.
                <br />
                2. Scroll down and choose <strong>Add to Home Screen</strong>.
              </p>
              <button
                type="button"
                className="zm-btn zm-btn--primary zm-btn--full"
                onClick={() => setShowIOSGuide(false)}
              >
                Got it
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};
