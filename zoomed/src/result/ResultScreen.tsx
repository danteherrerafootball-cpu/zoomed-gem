import React, { useEffect, useMemo, useState } from 'react';
import type { CaptureItem } from '../gallery/store';
import { Button } from '../ui/Button';
import { Icon } from '../ui/Icon';
import { vibrateTap } from '../util/haptics';
import { shareOrDownloadImage } from '../util/share';
import { useObjectUrl } from '../util/useObjectUrl';
import { ComparisonCard } from './ComparisonCard';
import { renderComparisonCard } from './renderComparison';

interface ResultScreenProps {
  item: CaptureItem;
  onClose: () => void;
  onOpenGallery: () => void;
  onToast: (msg: string) => void;
}

export const ResultScreen: React.FC<ResultScreenProps> = ({
  item,
  onClose,
  onOpenGallery,
  onToast,
}) => {
  const [previewMode, setPreviewMode] = useState<'card' | 'original' | 'framed'>(
    item.hasComparison ? 'card' : 'framed'
  );
  const [isExporting, setIsExporting] = useState(false);

  const fullUrl = useObjectUrl(item.fullBlob);
  const cropUrl = useObjectUrl(item.cropBlob);

  useEffect(() => {
    setPreviewMode(item.hasComparison ? 'card' : 'framed');
  }, [item.id, item.hasComparison]);

  const timestampSlug = useMemo(() => {
    const d = new Date(item.createdAt);
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(
      d.getHours()
    )}${pad(d.getMinutes())}${pad(d.getSeconds())}`;
  }, [item.createdAt]);

  const handleSaveFramed = async () => {
    vibrateTap();
    const outcome = await shareOrDownloadImage(
      item.cropBlob,
      `zoomed-${timestampSlug}.jpg`,
      'Zoomed photo'
    );
    if (outcome === 'downloaded') {
      onToast('Saved photo.');
    }
  };

  const handleShareComparison = async () => {
    if (isExporting) return;
    vibrateTap();
    setIsExporting(true);
    try {
      const blob = item.hasComparison
        ? await renderComparisonCard(item.fullBlob, item.cropBlob, item.box)
        : item.cropBlob;

      const outcome = await shareOrDownloadImage(
        blob,
        item.hasComparison
          ? `zoomed-comparison-${timestampSlug}.jpg`
          : `zoomed-${timestampSlug}.jpg`,
        'Zoomed — What you see. What Zoomed sees.',
        'What you see. What Zoomed sees.'
      );
      if (outcome === 'downloaded') {
        onToast(item.hasComparison ? 'Downloaded comparison card.' : 'Downloaded photo.');
      }
    } catch {
      onToast('Could not export image.');
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <main className="res-screen" data-screen="result" data-comparison={item.hasComparison ? 'yes' : 'no'}>
      <header className="res-topbar">
        <button
          type="button"
          className="zm-nav-btn"
          onClick={() => {
            vibrateTap();
            onClose();
          }}
          aria-label="Close and return to camera"
        >
          <Icon name="close" size={20} />
        </button>

        {item.hasComparison ? (
          <div className="res-segmented" role="tablist" aria-label="View mode">
            <button
              type="button"
              role="tab"
              aria-selected={previewMode === 'card'}
              className={`res-segmented__tab ${previewMode === 'card' ? 'is-active' : ''}`}
              onClick={() => setPreviewMode('card')}
            >
              Story
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={previewMode === 'original'}
              className={`res-segmented__tab ${previewMode === 'original' ? 'is-active' : ''}`}
              onClick={() => setPreviewMode('original')}
            >
              Original
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={previewMode === 'framed'}
              className={`res-segmented__tab ${previewMode === 'framed' ? 'is-active' : ''}`}
              onClick={() => setPreviewMode('framed')}
            >
              Framed
            </button>
          </div>
        ) : (
          <span className="res-topbar__label">Captured</span>
        )}

        <button
          type="button"
          className="zm-nav-btn"
          onClick={() => {
            vibrateTap();
            onOpenGallery();
          }}
          aria-label="Open gallery"
        >
          <Icon name="photo" size={20} />
        </button>
      </header>

      <section className="res-stage">
        {fullUrl && cropUrl && (
          item.hasComparison && previewMode === 'card' ? (
            <ComparisonCard
              fullUrl={fullUrl}
              cropUrl={cropUrl}
              box={item.box}
              onPreviewOriginal={() => setPreviewMode('original')}
              onPreviewFramed={() => setPreviewMode('framed')}
            />
          ) : (
            <figure className="res-single">
              <img
                src={previewMode === 'original' ? fullUrl : cropUrl}
                alt={
                  previewMode === 'original'
                    ? 'Original full photo'
                    : 'Framed photo captured with Zoomed'
                }
                className="res-single__img"
              />
              {item.hasComparison && (
                <figcaption className="res-caption">
                  {previewMode === 'original' ? 'what you see' : 'what Zoomed sees.'}
                </figcaption>
              )}
            </figure>
          )
        )}
      </section>

      <footer className="res-actions">
        <Button variant="primary" onClick={() => void handleSaveFramed()}>
          <Icon name="download" size={17} />
          <span>Save</span>
        </Button>

        <Button
          variant="ghost"
          onClick={() => void handleShareComparison()}
          disabled={isExporting}
        >
          <Icon name="share" size={17} />
          <span>{isExporting ? 'Preparing…' : 'Share'}</span>
        </Button>

        <Button
          variant="ghost"
          onClick={() => {
            vibrateTap();
            onClose();
          }}
        >
          Retake
        </Button>
      </footer>
    </main>
  );
};
