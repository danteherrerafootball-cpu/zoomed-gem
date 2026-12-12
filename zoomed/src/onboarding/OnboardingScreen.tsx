import React, { useRef } from 'react';
import { Button } from '../ui/Button';
import { Icon } from '../ui/Icon';
import { PWAInstallButton } from '../ui/PWAInstallButton';

interface OnboardingScreenProps {
  cameraSupported: boolean;
  permissionDenied: boolean;
  isRequesting: boolean;
  onOpenCamera: () => void;
  onPickPhotoFile: (file: File) => void;
  onTryDemo: () => void;
}

export const OnboardingScreen: React.FC<OnboardingScreenProps> = ({
  cameraSupported,
  permissionDenied,
  isRequesting,
  onOpenCamera,
  onPickPhotoFile,
  onTryDemo,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  return (
    <main className="onb-screen" data-screen="onboarding">
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        className="sr-only"
        tabIndex={-1}
        aria-hidden="true"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) onPickPhotoFile(file);
          e.target.value = '';
        }}
      />

      <header className="onb-header">
        <span className="zm-wordmark">
          Zoomed
          <Icon name="sparkle" size={16} className="zm-wordmark-sparkle" />
        </span>
        <PWAInstallButton surface="paper" />
      </header>

      <div className="onb-grid">
        <section className="onb-copy">
          <h1 className="onb-headline">
            What you see.
            <br />
            What Zoomed sees.
          </h1>
          <p className="onb-subline">
            Point at anything. It finds the shot inside.
          </p>

          {permissionDenied ? (
            <div className="onb-notice" role="alert">
              <p className="onb-notice__title">Camera access was blocked</p>
              <p className="onb-notice__body">
                In Chrome, tap the lock icon in the address bar, open <strong>Permissions</strong>,
                and allow <strong>Camera</strong>. Then try again.
              </p>
              <div className="onb-actions">
                <Button variant="primary" onClick={onOpenCamera} disabled={isRequesting}>
                  {isRequesting ? 'Opening…' : 'Try again'}
                </Button>
                <Button variant="ghost" onClick={() => fileInputRef.current?.click()}>
                  Pick a photo instead
                </Button>
              </div>
            </div>
          ) : !cameraSupported ? (
            <div className="onb-notice" role="status">
              <p className="onb-notice__title">No live camera available here</p>
              <p className="onb-notice__body">
                Camera access needs HTTPS and a device camera. You can still run Zoomed on any
                photo right now.
              </p>
              <div className="onb-actions">
                <Button variant="primary" onClick={() => fileInputRef.current?.click()}>
                  Pick a photo instead
                </Button>
                <Button variant="ghost" onClick={onTryDemo}>
                  Try sample scenes
                </Button>
              </div>
            </div>
          ) : (
            <div className="onb-actions">
              <Button variant="primary" onClick={onOpenCamera} disabled={isRequesting}>
                {isRequesting ? 'Opening camera…' : 'Open camera'}
              </Button>
              <button
                type="button"
                className="onb-text-link"
                onClick={onTryDemo}
              >
                Or try with sample photos
              </button>
            </div>
          )}

          <p className="onb-privacy">Your photos never leave your phone.</p>
        </section>

        {/* Visual editorial preview showing the core before/after concept */}
        <aside className="onb-visual" aria-label="Example comparison preview">
          <div className="onb-preview-card">
            <div className="onb-preview-main">
              <img
                src="/sample/poolside.jpg"
                alt="Sunlit Mediterranean pool terrace"
                className="onb-preview-main__img"
              />
              <span className="onb-preview-box" aria-hidden="true" />
            </div>
            <p className="onb-preview-caption">what you see</p>

            <svg className="onb-preview-arrow" viewBox="0 0 90 70" fill="none" aria-hidden="true">
              <path
                d="M12 8 C 36 16, 46 38, 28 52 C 20 58, 36 62, 74 56"
                stroke="currentColor"
                strokeWidth="1.9"
                strokeLinecap="round"
              />
              <path
                d="M66 49 L 76 56 L 67 63"
                stroke="currentColor"
                strokeWidth="1.9"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>

            <div className="onb-preview-polaroid">
              <div className="onb-preview-polaroid__crop">
                <img
                  src="/sample/poolside.jpg"
                  alt="Tightly composed parasol and palm crop"
                  className="onb-preview-polaroid__img"
                />
              </div>
              <span className="onb-preview-polaroid__cap">what Zoomed sees.</span>
            </div>
          </div>
        </aside>
      </div>
    </main>
  );
};
