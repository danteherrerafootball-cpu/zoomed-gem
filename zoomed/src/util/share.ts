import { downloadBlob } from './download';

export type ShareOutcome = 'shared' | 'downloaded' | 'cancelled';

/**
 * Share an image file via Web Share API when supported (`navigator.canShare({ files })`),
 * falling back cleanly to `<a download>` on desktop or unsupported browsers.
 * Never throws on user cancellation (AbortError).
 */
export async function shareOrDownloadImage(
  blob: Blob,
  filename: string,
  title: string,
  text?: string
): Promise<ShareOutcome> {
  const file = new File([blob], filename, { type: blob.type || 'image/jpeg' });

  if (
    typeof navigator !== 'undefined' &&
    typeof navigator.share === 'function' &&
    typeof navigator.canShare === 'function'
  ) {
    try {
      const shareData: ShareData = { files: [file], title, text };
      if (navigator.canShare(shareData)) {
        await navigator.share(shareData);
        return 'shared';
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        return 'cancelled';
      }
      // Fall through to download if share sheet fails
    }
  }

  downloadBlob(blob, filename);
  return 'downloaded';
}
