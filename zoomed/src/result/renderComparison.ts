import type { Box } from '../scan/types';

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

function drawCover(
  ctx: CanvasRenderingContext2D,
  bitmap: ImageBitmap,
  dx: number,
  dy: number,
  dw: number,
  dh: number
): void {
  const srcA = bitmap.width / bitmap.height;
  const dstA = dw / dh;
  let sx = 0;
  let sy = 0;
  let sw = bitmap.width;
  let sh = bitmap.height;

  if (srcA > dstA) {
    sw = bitmap.height * dstA;
    sx = (bitmap.width - sw) / 2;
  } else {
    sh = bitmap.width / dstA;
    sy = (bitmap.height - sh) / 2;
  }
  ctx.drawImage(bitmap, sx, sy, sw, sh, dx, dy, dw, dh);
}

/**
 * Render the shareable 1080x1350 editorial comparison card matching the on-screen ResultScreen.
 * Exports JPEG at quality 0.92.
 */
export async function renderComparisonCard(
  fullBlob: Blob,
  cropBlob: Blob,
  box: Box
): Promise<Blob> {
  if (typeof document !== 'undefined' && document.fonts?.ready) {
    try {
      await document.fonts.ready;
    } catch {
      // Proceed with fallback serif
    }
  }

  const [fullBmp, cropBmp] = await Promise.all([
    createImageBitmap(fullBlob),
    createImageBitmap(cropBlob),
  ]);

  try {
    const W = 1080;
    const H = 1350;
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('2D context unavailable');

    // 1. Cream paper background
    ctx.fillStyle = '#EAE3D9';
    ctx.fillRect(0, 0, W, H);

    // Subtle wordmark top-left
    ctx.fillStyle = '#1A1612';
    ctx.font = '400 34px "Instrument Serif", Georgia, serif';
    ctx.textBaseline = 'top';
    ctx.fillText('Zoomed ✦', 68, 54);

    // 2. Full photo ("what you see") in upper-left region preserving true aspect ratio
    const fullAspect = fullBmp.width / Math.max(1, fullBmp.height);
    const maxFullW = 640;
    const maxFullH = 740;
    let fullW = maxFullW;
    let fullH = fullW / fullAspect;
    if (fullH > maxFullH) {
      fullH = maxFullH;
      fullW = fullH * fullAspect;
    }
    const fullX = 68;
    const fullY = 132;

    // Soft editorial shadow under full photo
    ctx.save();
    ctx.shadowColor = 'rgba(26, 22, 18, 0.14)';
    ctx.shadowBlur = 32;
    ctx.shadowOffsetY = 14;
    drawRoundedRect(ctx, fullX, fullY, fullW, fullH, 12);
    ctx.fillStyle = '#1A1612';
    ctx.fill();
    ctx.restore();

    ctx.save();
    drawRoundedRect(ctx, fullX, fullY, fullW, fullH, 12);
    ctx.clip();
    ctx.drawImage(fullBmp, fullX, fullY, fullW, fullH);
    ctx.restore();

    // Rounded yellow rectangle on the cropped region
    const bx = fullX + (box.cx - box.bw / 2) * fullW;
    const by = fullY + (box.cy - box.bh / 2) * fullH;
    const bw = box.bw * fullW;
    const bh = box.bh * fullH;

    ctx.save();
    drawRoundedRect(ctx, bx, by, bw, bh, 18);
    ctx.strokeStyle = '#FFD60A';
    ctx.lineWidth = 6;
    ctx.shadowColor = 'rgba(255, 214, 10, 0.35)';
    ctx.shadowBlur = 20;
    ctx.stroke();
    ctx.restore();

    // Caption under full photo: "what you see"
    ctx.save();
    ctx.fillStyle = '#6B6259';
    ctx.font = 'italic 400 36px "Instrument Serif", Georgia, serif';
    ctx.textBaseline = 'top';
    ctx.fillText('what you see', fullX + 6, fullY + fullH + 22);
    ctx.restore();

    // 3. Tilted polaroid card overlapping lower-right
    const polW = 490;
    const pad = 22;
    const bottomArea = 104;
    const cropAspect = cropBmp.width / Math.max(1, cropBmp.height);
    const imgW = polW - pad * 2;
    const imgH = Math.min(540, Math.max(320, imgW / cropAspect));
    const polH = pad + imgH + bottomArea;

    const polCenterX = W - 68 - polW / 2;
    const polCenterY = H - 72 - polH / 2;

    // Draw Polaroid (+3 deg tilt)
    ctx.save();
    ctx.translate(polCenterX, polCenterY);
    ctx.rotate((3 * Math.PI) / 180);

    ctx.shadowColor = 'rgba(26, 22, 18, 0.20)';
    ctx.shadowBlur = 46;
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = 22;
    drawRoundedRect(ctx, -polW / 2, -polH / 2, polW, polH, 6);
    ctx.fillStyle = '#FAF8F3';
    ctx.fill();

    // Reset shadow for inner photo
    ctx.shadowColor = 'transparent';
    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;

    ctx.save();
    drawRoundedRect(ctx, -polW / 2 + pad, -polH / 2 + pad, imgW, imgH, 3);
    ctx.clip();
    drawCover(ctx, cropBmp, -polW / 2 + pad, -polH / 2 + pad, imgW, imgH);
    ctx.restore();

    // Polaroid caption: "what Zoomed sees."
    ctx.fillStyle = '#1A1612';
    ctx.font = 'italic 400 40px "Instrument Serif", Georgia, serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('what Zoomed sees.', 0, -polH / 2 + pad + imgH + bottomArea / 2 + 2);
    ctx.restore();

    // 4. Hand-drawn curved ink arrow in the cream gap from below full photo into polaroid edge
    const polLeftEdge = polCenterX - polW / 2;
    const arrowStartX = fullX + fullW * 0.56;
    const arrowStartY = fullY + fullH + 20;
    const arrowEndX = polLeftEdge - 14;
    const arrowEndY = Math.min(H - 135, fullY + fullH + 175);

    ctx.save();
    ctx.strokeStyle = '#1A1612';
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    const ctrl1X = arrowStartX + 46;
    const ctrl1Y = arrowStartY + 54;
    const ctrl2X = arrowStartX - 38;
    const ctrl2Y = arrowEndY + 26;
    ctx.moveTo(arrowStartX, arrowStartY);
    ctx.bezierCurveTo(ctrl1X, ctrl1Y, ctrl2X, ctrl2Y, arrowEndX, arrowEndY);
    ctx.stroke();

    // Arrowhead
    const angle = Math.atan2(arrowEndY - ctrl2Y, arrowEndX - ctrl2X);
    const headLen = 20;
    ctx.beginPath();
    ctx.moveTo(arrowEndX, arrowEndY);
    ctx.lineTo(
      arrowEndX - headLen * Math.cos(angle - 0.55),
      arrowEndY - headLen * Math.sin(angle - 0.55)
    );
    ctx.moveTo(arrowEndX, arrowEndY);
    ctx.lineTo(
      arrowEndX - headLen * Math.cos(angle + 0.55),
      arrowEndY - headLen * Math.sin(angle + 0.55)
    );
    ctx.stroke();
    ctx.restore();

    return await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (blob) => {
          if (blob) resolve(blob);
          else reject(new Error('Failed to export comparison JPEG'));
        },
        'image/jpeg',
        0.92
      );
    });
  } finally {
    fullBmp.close();
    cropBmp.close();
  }
}
