import type { AspectId, Box } from '../scan/types';
import { aspectsMatch, boxToPixelRect, centeredAspectBox } from './cropMath';

export interface CaptureOutput {
  fullBlob: Blob;
  cropBlob: Blob;
  thumbBlob: Blob;
  box: Box;
  hasComparison: boolean;
  lowResWarning: boolean;
  aspect: AspectId;
}

function canvasToBlob(canvas: HTMLCanvasElement, quality = 0.92): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error('Failed to encode JPEG'));
      },
      'image/jpeg',
      quality
    );
  });
}

async function createThumbFromCanvas(source: HTMLCanvasElement, maxSide = 480): Promise<Blob> {
  const sw = source.width;
  const sh = source.height;
  const scale = Math.min(1, maxSide / Math.max(sw, sh));
  const tw = Math.max(1, Math.round(sw * scale));
  const th = Math.max(1, Math.round(sh * scale));

  const thumb = document.createElement('canvas');
  thumb.width = tw;
  thumb.height = th;
  const ctx = thumb.getContext('2d');
  if (!ctx) throw new Error('2D context unavailable');
  ctx.drawImage(source, 0, 0, tw, th);
  return canvasToBlob(thumb, 0.84);
}

async function tryTakePhoto(
  track: MediaStreamTrack | null,
  previewW: number,
  previewH: number,
  timeoutMs = 1200
): Promise<ImageBitmap | null> {
  if (!track || typeof window === 'undefined') return null;
  const ImageCaptureCtor = (window as unknown as {
    ImageCapture?: new (t: MediaStreamTrack) => { takePhoto: () => Promise<Blob> };
  }).ImageCapture;
  if (!ImageCaptureCtor) return null;

  try {
    const ic = new ImageCaptureCtor(track);
    const blob = await Promise.race<Blob | null>([
      ic.takePhoto(),
      new Promise<null>((resolve) => window.setTimeout(() => resolve(null), timeoutMs)),
    ]);
    if (!blob) return null;

    const bitmap = await createImageBitmap(blob, { imageOrientation: 'from-image' });
    if (!aspectsMatch(previewW, previewH, bitmap.width, bitmap.height, 0.02)) {
      bitmap.close();
      return null;
    }
    return bitmap;
  } catch {
    return null;
  }
}

export async function captureFromVideo(
  video: HTMLVideoElement,
  track: MediaStreamTrack | null,
  box: Box | null,
  aspect: AspectId,
  mirrored: boolean
): Promise<CaptureOutput> {
  const vw = video.videoWidth;
  const vh = video.videoHeight;
  if (vw <= 0 || vh <= 0) {
    throw new Error('Video stream is not ready');
  }

  let bitmap: ImageBitmap | null = null;
  if (!mirrored) {
    bitmap = await tryTakePhoto(track, vw, vh, 1200);
  }

  const fullW = bitmap ? bitmap.width : vw;
  const fullH = bitmap ? bitmap.height : vh;

  const fullCanvas = document.createElement('canvas');
  fullCanvas.width = fullW;
  fullCanvas.height = fullH;
  const fullCtx = fullCanvas.getContext('2d');
  if (!fullCtx) {
    bitmap?.close();
    throw new Error('2D context unavailable');
  }

  if (bitmap) {
    fullCtx.drawImage(bitmap, 0, 0, fullW, fullH);
    bitmap.close();
  } else {
    fullCtx.save();
    if (mirrored) {
      fullCtx.translate(fullW, 0);
      fullCtx.scale(-1, 1);
    }
    fullCtx.drawImage(video, 0, 0, fullW, fullH);
    fullCtx.restore();
  }

  return cropAndEncode(fullCanvas, box, aspect);
}

export async function captureFromImage(
  image: HTMLImageElement,
  box: Box | null,
  aspect: AspectId
): Promise<CaptureOutput> {
  const fullW = image.naturalWidth || image.width;
  const fullH = image.naturalHeight || image.height;
  if (fullW <= 0 || fullH <= 0) {
    throw new Error('Image is not ready');
  }

  const fullCanvas = document.createElement('canvas');
  fullCanvas.width = fullW;
  fullCanvas.height = fullH;
  const fullCtx = fullCanvas.getContext('2d');
  if (!fullCtx) throw new Error('2D context unavailable');

  fullCtx.drawImage(image, 0, 0, fullW, fullH);
  return cropAndEncode(fullCanvas, box, aspect);
}

async function cropAndEncode(
  fullCanvas: HTMLCanvasElement,
  scanBox: Box | null,
  aspect: AspectId
): Promise<CaptureOutput> {
  const fullW = fullCanvas.width;
  const fullH = fullCanvas.height;
  const hasComparison = scanBox !== null;
  const effectiveBox = scanBox ?? centeredAspectBox(fullW, fullH, aspect);
  const rect = boxToPixelRect(effectiveBox, fullW, fullH);

  const cropCanvas = document.createElement('canvas');
  cropCanvas.width = rect.sw;
  cropCanvas.height = rect.sh;
  const cropCtx = cropCanvas.getContext('2d');
  if (!cropCtx) throw new Error('2D context unavailable');

  cropCtx.drawImage(
    fullCanvas,
    rect.sx,
    rect.sy,
    rect.sw,
    rect.sh,
    0,
    0,
    rect.sw,
    rect.sh
  );

  const [fullBlob, cropBlob, thumbBlob] = await Promise.all([
    canvasToBlob(fullCanvas, 0.92),
    canvasToBlob(cropCanvas, 0.92),
    createThumbFromCanvas(cropCanvas, 480),
  ]);

  const shortEdge = Math.min(rect.sw, rect.sh);
  return {
    fullBlob,
    cropBlob,
    thumbBlob,
    box: effectiveBox,
    hasComparison,
    lowResWarning: hasComparison && shortEdge < 1080,
    aspect,
  };
}
