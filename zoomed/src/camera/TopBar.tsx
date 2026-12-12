import React, { useEffect, useRef, useState } from 'react';
import { ASPECT_ORDER, type AspectId } from '../scan/types';
import { Icon } from '../ui/Icon';
import { PWAInstallButton } from '../ui/PWAInstallButton';
import { vibrateTap } from '../util/haptics';

interface TopBarProps {
  aspect: AspectId;
  onCycleAspect: () => void;
  showGrid: boolean;
  onToggleGrid: () => void;
  debug: boolean;
  onToggleDebug: () => void;
  isDemoMode: boolean;
  onFlipCamera: () => void;
  onPickPhoto: () => void;
  onToggleDemoMode: () => void;
  onOpenAbout: () => void;
}

export const TopBar: React.FC<TopBarProps> = ({
  aspect,
  onCycleAspect,
  showGrid,
  onToggleGrid,
  debug,
  onToggleDebug,
  isDemoMode,
  onFlipCamera,
  onPickPhoto,
  onToggleDemoMode,
  onOpenAbout,
}) => {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [menuOpen]);

  const nextAspect =
    ASPECT_ORDER[(ASPECT_ORDER.indexOf(aspect) + 1) % ASPECT_ORDER.length];

  return (
    <header className="cam-topbar">
      <div className="cam-topbar__left">
        <button
          type="button"
          className="cam-aspect-chip"
          onClick={() => {
            vibrateTap();
            onCycleAspect();
          }}
          aria-label={`Aspect ratio ${aspect}. Tap to switch to ${nextAspect}`}
        >
          {aspect}
        </button>
      </div>

      <div className="cam-topbar__right" ref={menuRef}>
        <button
          type="button"
          className={`cam-icon-btn ${showGrid ? 'is-active' : ''}`}
          onClick={() => {
            vibrateTap();
            onToggleGrid();
          }}
          aria-label={showGrid ? 'Hide rule-of-thirds grid' : 'Show rule-of-thirds grid'}
          aria-pressed={showGrid}
        >
          <Icon name="grid" size={19} />
        </button>

        <button
          type="button"
          className="cam-icon-btn"
          onClick={() => {
            vibrateTap();
            setMenuOpen((o) => !o);
          }}
          aria-label="Camera menu"
          aria-expanded={menuOpen}
          aria-haspopup="menu"
        >
          <Icon name="more" size={20} />
        </button>

        {menuOpen && (
          <div className="cam-menu" role="menu">
            {!isDemoMode && (
              <button
                type="button"
                role="menuitem"
                className="cam-menu__item"
                onClick={() => {
                  setMenuOpen(false);
                  onFlipCamera();
                }}
              >
                <Icon name="flip" size={17} />
                <span>Flip camera</span>
              </button>
            )}

            <button
              type="button"
              role="menuitem"
              className="cam-menu__item"
              onClick={() => {
                setMenuOpen(false);
                onPickPhoto();
              }}
            >
              <Icon name="photo" size={17} />
              <span>Pick a photo</span>
            </button>

            <button
              type="button"
              role="menuitem"
              className="cam-menu__item"
              onClick={() => {
                setMenuOpen(false);
                onToggleDemoMode();
              }}
            >
              <Icon name="camera" size={17} />
              <span>{isDemoMode ? 'Use live camera' : 'Try sample photos'}</span>
            </button>

            <button
              type="button"
              role="menuitemcheckbox"
              aria-checked={debug}
              className="cam-menu__item"
              onClick={() => {
                setMenuOpen(false);
                onToggleDebug();
              }}
            >
              <Icon name="bug" size={17} />
              <span>Debug overlay</span>
              {debug && <Icon name="check" size={15} className="cam-menu__check" />}
            </button>

            <button
              type="button"
              role="menuitem"
              className="cam-menu__item"
              onClick={() => {
                setMenuOpen(false);
                onOpenAbout();
              }}
            >
              <Icon name="info" size={17} />
              <span>About &amp; privacy</span>
            </button>

            <div className="cam-menu__install">
              <PWAInstallButton surface="dark" />
            </div>
          </div>
        )}
      </div>
    </header>
  );
};
