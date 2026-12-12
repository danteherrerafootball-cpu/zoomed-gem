import { SCAN_CONFIG } from './config';
import type { ScanConfig } from './types';

// Precomputed 256-entry sRGB -> linear LUT for fast Lab conversion.
const SRGB_TO_LINEAR = new Float32Array(256);
for (let i = 0; i < 256; i++) {
  const c = i / 255;
  SRGB_TO_LINEAR[i] = c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

const D65_XN = 0.95047;
const D65_YN = 1.0;
const D65_ZN = 1.08883;

function labF(t: number): number {
  return t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116;
}

export interface LabChannels {
  L: Float32Array;
  a: Float32Array;
  b: Float32Array;
}

/**
 * Convert an RGBA Uint8ClampedArray (length = width * height * 4) to CIE Lab.
 */
export function rgbaToLab(
  rgba: Uint8ClampedArray | Uint8Array,
  width: number,
  height: number
): LabChannels {
  const n = width * height;
  const L = new Float32Array(n);
  const a = new Float32Array(n);
  const b = new Float32Array(n);

  for (let i = 0; i < n; i++) {
    const o = i * 4;
    const r = SRGB_TO_LINEAR[rgba[o]];
    const g = SRGB_TO_LINEAR[rgba[o + 1]];
    const bl = SRGB_TO_LINEAR[rgba[o + 2]];

    // sRGB D65 -> XYZ
    const x = (r * 0.4124564 + g * 0.3575761 + bl * 0.1804375) / D65_XN;
    const y = (r * 0.2126729 + g * 0.7151522 + bl * 0.072175) / D65_YN;
    const z = (r * 0.0193339 + g * 0.119192 + bl * 0.9503041) / D65_ZN;

    const fx = labF(x);
    const fy = labF(y);
    const fz = labF(z);

    L[i] = 116 * fy - 16;
    a[i] = 500 * (fx - fy);
    b[i] = 200 * (fy - fz);
  }

  return { L, a, b };
}

/**
 * Separable O(n) box blur with running sums and border clamping.
 */
export function boxBlur(
  src: Float32Array,
  width: number,
  height: number,
  radius: number
): Float32Array {
  const n = width * height;
  const tmp = new Float32Array(n);
  const dst = new Float32Array(n);
  if (radius <= 0 || width <= 0 || height <= 0) {
    dst.set(src);
    return dst;
  }

  const win = 2 * radius + 1;
  const invWin = 1 / win;

  // Horizontal pass
  for (let y = 0; y < height; y++) {
    const row = y * width;
    let sum = 0;
    for (let dx = -radius; dx <= radius; dx++) {
      const sx = dx < 0 ? 0 : dx >= width ? width - 1 : dx;
      sum += src[row + sx];
    }
    tmp[row] = sum * invWin;

    for (let x = 1; x < width; x++) {
      const removeIdx = x - radius - 1;
      const addIdx = x + radius;
      const rx = removeIdx < 0 ? 0 : removeIdx;
      const ax = addIdx >= width ? width - 1 : addIdx;
      sum += src[row + ax] - src[row + rx];
      tmp[row + x] = sum * invWin;
    }
  }

  // Vertical pass
  for (let x = 0; x < width; x++) {
    let sum = 0;
    for (let dy = -radius; dy <= radius; dy++) {
      const sy = dy < 0 ? 0 : dy >= height ? height - 1 : dy;
      sum += tmp[sy * width + x];
    }
    dst[x] = sum * invWin;

    for (let y = 1; y < height; y++) {
      const removeIdx = y - radius - 1;
      const addIdx = y + radius;
      const ry = removeIdx < 0 ? 0 : removeIdx;
      const ay = addIdx >= height ? height - 1 : addIdx;
      sum += tmp[ay * width + x] - tmp[ry * width + x];
      dst[y * width + x] = sum * invWin;
    }
  }

  return dst;
}

/**
 * Normalise a non-negative array by its 99th percentile and clamp to [0, 1].
 * Returns zeros if the map is essentially flat (prevents amplifying noise).
 */
export function normalizeByPercentile99(arr: Float32Array, minScale = 1e-3): Float32Array {
  const n = arr.length;
  const out = new Float32Array(n);
  if (n === 0) return out;

  const sorted = Float32Array.from(arr);
  sorted.sort();
  const p99Index = Math.min(n - 1, Math.floor(n * 0.99));
  const p99 = sorted[p99Index];

  if (p99 < minScale) {
    return out;
  }

  const inv = 1 / p99;
  for (let i = 0; i < n; i++) {
    const v = arr[i] * inv;
    out[i] = v > 1 ? 1 : v < 0 ? 0 : v;
  }
  return out;
}

function centerSurroundContrast(
  channel: Float32Array,
  width: number,
  height: number,
  minScale: number
): Float32Array {
  const fine = boxBlur(channel, width, height, 1);
  const coarse8 = boxBlur(channel, width, height, 8);
  const coarse16 = boxBlur(channel, width, height, 16);
  const n = width * height;
  const diff = new Float32Array(n);

  for (let i = 0; i < n; i++) {
    diff[i] = 0.5 * (Math.abs(fine[i] - coarse8[i]) + Math.abs(fine[i] - coarse16[i]));
  }

  return normalizeByPercentile99(diff, minScale);
}

function sobelEdgeDensity(L: Float32Array, width: number, height: number): Float32Array {
  const n = width * height;
  const mag = new Float32Array(n);

  for (let y = 0; y < height; y++) {
    const ym1 = y > 0 ? y - 1 : 0;
    const yp1 = y < height - 1 ? y + 1 : height - 1;
    for (let x = 0; x < width; x++) {
      const xm1 = x > 0 ? x - 1 : 0;
      const xp1 = x < width - 1 ? x + 1 : width - 1;

      const tl = L[ym1 * width + xm1];
      const tc = L[ym1 * width + x];
      const tr = L[ym1 * width + xp1];
      const ml = L[y * width + xm1];
      const mr = L[y * width + xp1];
      const bl = L[yp1 * width + xm1];
      const bc = L[yp1 * width + x];
      const br = L[yp1 * width + xp1];

      const gx = -tl + tr - 2 * ml + 2 * mr - bl + br;
      const gy = -tl - 2 * tc - tr + bl + 2 * bc + br;
      mag[y * width + x] = Math.hypot(gx, gy);
    }
  }

  const blurred = boxBlur(mag, width, height, 2);
  // L is in [0, 100]; Sobel magnitudes on real edges are typically > 2.0
  return normalizeByPercentile99(blurred, 0.5);
}

export interface SaliencyOutput {
  map: Float32Array;
  found: boolean;
  rawMax: number;
  rawStd: number;
}

/**
 * Compute saliency map S(x, y) in [0, 1] per spec §6.2.
 */
export function computeSaliency(
  rgba: Uint8ClampedArray | Uint8Array,
  width: number,
  height: number,
  config: ScanConfig = SCAN_CONFIG
): SaliencyOutput {
  const n = width * height;
  if (n === 0) {
    return { map: new Float32Array(0), found: false, rawMax: 0, rawStd: 0 };
  }

  const { L, a, b } = rgbaToLab(rgba, width, height);

  // Use perceptual minimum scales in Lab units so flat/uniform scenes stay 0
  const cL = centerSurroundContrast(L, width, height, 0.5);
  const ca = centerSurroundContrast(a, width, height, 0.5);
  const cb = centerSurroundContrast(b, width, height, 0.5);

  const smoothL = boxBlur(L, width, height, 1);
  const E = sobelEdgeDensity(smoothL, width, height);

  const raw = new Float32Array(n);
  const invTwoSigmaSq = 1 / (2 * 0.35 * 0.35);

  let rawMax = 0;
  let sum = 0;
  let sumSq = 0;

  for (let y = 0; y < height; y++) {
    const ny = (y + 0.5) / height - 0.5;
    const nySq = ny * ny;
    const row = y * width;
    for (let x = 0; x < width; x++) {
      const idx = row + x;
      const nx = (x + 0.5) / width - 0.5;
      const G = Math.exp(-(nx * nx + nySq) * invTwoSigmaSq);

      const C = 0.4 * cL[idx] + 0.3 * ca[idx] + 0.3 * cb[idx];
      const base = (0.75 * C + 0.25 * E[idx]) * (0.7 + 0.3 * G);
      const s = Math.pow(Math.max(0, base), 1.5);
      raw[idx] = s;
      if (s > rawMax) rawMax = s;
      sum += s;
      sumSq += s * s;
    }
  }

  const mean = sum / n;
  const variance = Math.max(0, sumSq / n - mean * mean);
  const rawStd = Math.sqrt(variance);

  if (rawMax < config.minSaliencyMax || rawStd < config.minSaliencyStd) {
    return { map: new Float32Array(n), found: false, rawMax, rawStd };
  }

  // Normalise to [0, 1]
  const map = new Float32Array(n);
  const invMax = 1 / rawMax;
  for (let i = 0; i < n; i++) {
    map[i] = raw[i] * invMax;
  }

  return { map, found: true, rawMax, rawStd };
}
