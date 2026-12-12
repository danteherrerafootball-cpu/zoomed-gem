import React, { useMemo, useRef, useState } from 'react';
import { Button } from '../ui/Button';
import { Icon } from '../ui/Icon';
import { vibrateTap } from '../util/haptics';
import { useObjectUrl } from '../util/useObjectUrl';
import type { CaptureItem } from './store';

interface GalleryScreenProps {
  items: CaptureItem[];
  onBack: () => void;
  onSelect: (item: CaptureItem) => void;
  onDelete: (id: string) => Promise<void>;
}

const GalleryTile: React.FC<{
  item: CaptureItem;
  editMode: boolean;
  onSelect: () => void;
  onRequestDelete: () => void;
  onLongPress: () => void;
}> = ({ item, editMode, onSelect, onRequestDelete, onLongPress }) => {
  const thumbUrl = useObjectUrl(item.thumbBlob);
  const pressTimerRef = useRef<number | null>(null);
  const longPressedRef = useRef(false);

  const dateLabel = useMemo(() => {
    try {
      return new Intl.DateTimeFormat(undefined, {
        month: 'short',
        day: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
      }).format(new Date(item.createdAt));
    } catch {
      return 'Captured photo';
    }
  }, [item.createdAt]);

  const cancelLongPress = () => {
    if (pressTimerRef.current !== null) {
      window.clearTimeout(pressTimerRef.current);
      pressTimerRef.current = null;
    }
  };

  return (
    <div className="gal-tile">
      <button
        type="button"
        className="gal-tile__btn"
        aria-label={`Open photo from ${dateLabel}`}
        onPointerDown={() => {
          longPressedRef.current = false;
          if (!editMode) {
            pressTimerRef.current = window.setTimeout(() => {
              longPressedRef.current = true;
              vibrateTap();
              onLongPress();
            }, 480);
          }
        }}
        onPointerUp={cancelLongPress}
        onPointerLeave={cancelLongPress}
        onPointerCancel={cancelLongPress}
        onClick={() => {
          if (longPressedRef.current) return;
          if (editMode) {
            onRequestDelete();
          } else {
            onSelect();
          }
        }}
      >
        {thumbUrl && (
          <img src={thumbUrl} alt={`Framed capture from ${dateLabel}`} className="gal-tile__img" />
        )}
      </button>

      {editMode && (
        <button
          type="button"
          className="gal-tile__delete"
          aria-label={`Delete photo from ${dateLabel}`}
          onClick={(e) => {
            e.stopPropagation();
            onRequestDelete();
          }}
        >
          <Icon name="trash" size={16} />
        </button>
      )}
    </div>
  );
};

export const GalleryScreen: React.FC<GalleryScreenProps> = ({
  items,
  onBack,
  onSelect,
  onDelete,
}) => {
  const [editMode, setEditMode] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<CaptureItem | null>(null);

  const confirmDelete = async () => {
    if (!pendingDelete) return;
    const id = pendingDelete.id;
    setPendingDelete(null);
    await onDelete(id);
  };

  return (
    <main className="gal-screen" data-screen="gallery">
      <header className="gal-header">
        <button
          type="button"
          className="zm-nav-btn"
          onClick={() => {
            vibrateTap();
            onBack();
          }}
          aria-label="Back to camera"
        >
          <Icon name="chevron" size={20} />
          <span>Camera</span>
        </button>

        <h1 className="gal-title">Gallery</h1>

        {items.length > 0 ? (
          <button
            type="button"
            className="zm-nav-btn gal-edit-btn"
            onClick={() => {
              vibrateTap();
              setEditMode((e) => !e);
            }}
          >
            {editMode ? 'Done' : 'Edit'}
          </button>
        ) : (
          <span className="gal-header__spacer" aria-hidden="true" />
        )}
      </header>

      {items.length === 0 ? (
        <section className="gal-empty" aria-label="Empty gallery">
          <p className="gal-empty__quote">Nothing here yet. Point at something.</p>
          <Button variant="primary" onClick={onBack}>
            Back to camera
          </Button>
        </section>
      ) : (
        <section className="gal-grid-wrap" aria-label="Saved frames">
          <div className="gal-grid" data-testid="gallery-grid">
            {items.map((item) => (
              <GalleryTile
                key={item.id}
                item={item}
                editMode={editMode}
                onSelect={() => onSelect(item)}
                onRequestDelete={() => setPendingDelete(item)}
                onLongPress={() => setEditMode(true)}
              />
            ))}
          </div>
        </section>
      )}

      {pendingDelete && (
        <div
          className="zm-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-confirm-title"
          onClick={() => setPendingDelete(null)}
        >
          <div className="zm-modal-card" onClick={(e) => e.stopPropagation()}>
            <h2 id="delete-confirm-title" className="zm-modal-title">
              Delete this frame?
            </h2>
            <p className="zm-modal-body">
              Both the full photo and the cropped frame will be removed from this device.
            </p>
            <div className="zm-modal-actions">
              <Button variant="ghost" onClick={() => setPendingDelete(null)}>
                Cancel
              </Button>
              <Button variant="primary" onClick={() => void confirmDelete()}>
                Delete
              </Button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
};
