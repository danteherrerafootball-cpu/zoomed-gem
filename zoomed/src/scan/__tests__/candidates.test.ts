import { describe, expect, it } from 'vitest';
import { computeBoxHeight, findBestCandidates, generateCandidateBoxes } from '../candidates';
import { computeSaliency } from '../saliency';
import { ASPECT_RATIOS } from '../types';

function makeImage(
  width: number,
  height: number,
  bg: [number, number, number] = [18, 20, 24]
): Uint8ClampedArray {
  const rgba = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < width * height; i++) {
    rgba[i * 4] = bg[0];
    rgba[i * 4 + 1] = bg[1];
    rgba[i * 4 + 2] = bg[2];
    rgba[i * 4 + 3] = 255;
  }
  return rgba;
}

function drawBlob(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  cxNorm: number,
  cyNorm: number,
  radiusPx: number,
  color: [number, number, number]
): void {
  const cx = cxNorm * width;
  const cy = cyNorm * height;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const d = Math.hypot(x - cx, y - cy);
      if (d <= radiusPx) {
        const t = Math.exp(-(d * d) / (2 * (radiusPx * 0.55) ** 2));
        const idx = (y * width + x) * 4;
        rgba[idx] = Math.min(255, Math.round(rgba[idx] * (1 - t) + color[0] * t));
        rgba[idx + 1] = Math.min(255, Math.round(rgba[idx + 1] * (1 - t) + color[1] * t));
        rgba[idx + 2] = Math.min(255, Math.round(rgba[idx + 2] * (1 - t) + color[2] * t));
      }
    }
  }
}

describe('candidate box geometry', () => {
  it('satisfies bh === bw for a 3:4 frame with 3:4 output aspect', () => {
    const bh = computeBoxHeight(0.6, 96, 128, ASPECT_RATIOS['3:4']);
    expect(bh).toBeCloseTo(0.6, 6);
  });

  it('satisfies bh = 0.75 * bw for a 3:4 frame with 1:1 output aspect', () => {
    const bh = computeBoxHeight(0.8, 96, 128, ASPECT_RATIOS['1:1']);
    expect(bh).toBeCloseTo(0.6, 6);
  });

  it('keeps all generated candidate boxes completely within [0, 1]', () => {
    const boxes = generateCandidateBoxes(96, 128, '1:1');
    expect(boxes.length).toBeGreaterThan(500);
    for (const b of boxes) {
      expect(b.cx - b.bw / 2).toBeGreaterThanOrEqual(-1e-6);
      expect(b.cx + b.bw / 2).toBeLessThanOrEqual(1 + 1e-6);
      expect(b.cy - b.bh / 2).toBeGreaterThanOrEqual(-1e-6);
      expect(b.cy + b.bh / 2).toBeLessThanOrEqual(1 + 1e-6);
    }
  });
});

describe('synthetic scene scan accuracy', () => {
  const W = 96;
  const H = 128;

  it('(a) dark image with bright blob in upper-right -> best box contains blob without cutting it', () => {
    const img = makeImage(W, H, [14, 16, 20]);
    const blobX = 0.76;
    const blobY = 0.24;
    drawBlob(img, W, H, blobX, blobY, 10, [255, 220, 60]);

    const sal = computeSaliency(img, W, H);
    expect(sal.found).toBe(true);

    const { best } = findBestCandidates(sal.map, W, H, '3:4', null);
    expect(best).not.toBeNull();
    const box = best!.box;

    // Blob centre must lie comfortably inside the box with margin (not sliced by edge)
    const x0 = box.cx - box.bw / 2;
    const x1 = box.cx + box.bw / 2;
    const y0 = box.cy - box.bh / 2;
    const y1 = box.cy + box.bh / 2;

    expect(blobX).toBeGreaterThan(x0 + 0.04);
    expect(blobX).toBeLessThan(x1 - 0.04);
    expect(blobY).toBeGreaterThan(y0 + 0.04);
    expect(blobY).toBeLessThan(y1 - 0.04);
    expect(best!.breakdown.cutPenalty).toBeLessThan(0.25);
  });

  it('(b) uniform flat image -> found: false', () => {
    const img = makeImage(W, H, [120, 125, 130]);
    const sal = computeSaliency(img, W, H);
    expect(sal.found).toBe(false);
  });

  it('(c) two blobs of different strength -> stronger blob wins', () => {
    const img = makeImage(W, H, [20, 22, 26]);
    // Weak muted blob in lower-left
    drawBlob(img, W, H, 0.22, 0.78, 8, [65, 68, 72]);
    // Strong vivid bright blob in upper-right
    drawBlob(img, W, H, 0.75, 0.25, 11, [255, 120, 40]);

    const sal = computeSaliency(img, W, H);
    expect(sal.found).toBe(true);

    const { best } = findBestCandidates(sal.map, W, H, '3:4', null);
    expect(best).not.toBeNull();
    const box = best!.box;

    // Box centre should favour the upper-right strong blob over the lower-left weak blob
    expect(box.cx).toBeGreaterThan(0.5);
    expect(box.cy).toBeLessThan(0.5);
  });

  it('(d) same scene twice with slight noise -> box moves less than 3% (stability)', () => {
    const img1 = makeImage(W, H, [22, 24, 30]);
    drawBlob(img1, W, H, 0.68, 0.34, 12, [245, 200, 70]);

    const img2 = new Uint8ClampedArray(img1);
    let seed = 42;
    for (let i = 0; i < W * H; i++) {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      const noise = ((seed & 7) - 3); // +-3 intensity jitter
      img2[i * 4] = Math.max(0, Math.min(255, img2[i * 4] + noise));
      img2[i * 4 + 1] = Math.max(0, Math.min(255, img2[i * 4 + 1] + noise));
      img2[i * 4 + 2] = Math.max(0, Math.min(255, img2[i * 4 + 2] + noise));
    }

    const sal1 = computeSaliency(img1, W, H);
    const res1 = findBestCandidates(sal1.map, W, H, '3:4', null);
    expect(res1.best).not.toBeNull();

    const sal2 = computeSaliency(img2, W, H);
    const res2 = findBestCandidates(sal2.map, W, H, '3:4', res1.best!.box);
    expect(res2.best).not.toBeNull();

    const move = Math.hypot(
      res1.best!.box.cx - res2.best!.box.cx,
      res1.best!.box.cy - res2.best!.box.cy
    );
    expect(move).toBeLessThan(0.03);
  });
});
