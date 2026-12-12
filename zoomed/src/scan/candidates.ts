import { SCAN_CONFIG } from './config';
import { buildIntegralImage, queryIntegralRect, type IntegralImage } from './integral';
import { ASPECT_RATIOS, type AspectId, type Box, type ScanConfig, type ScoreBreakdown, type ScoredCandidate } from './types';

const EPS = 1e-6;

const THIRDS_POINTS: ReadonlyArray<[number, number]> = [
  [1 / 3, 1 / 3],
  [2 / 3, 1 / 3],
  [1 / 3, 2 / 3],
  [2 / 3, 2 / 3],
];

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

/**
 * Compute normalised box height `bh` for a normalised box width `bw`,
 * frame aspect `frameW / frameH`, and desired output aspect `A = outW / outH`.
 */
export function computeBoxHeight(
  bw: number,
  frameW: number,
  frameH: number,
  outputAspect: number
): number {
  return (bw * (frameW / frameH)) / outputAspect;
}

/**
 * Intersection over Union (IoU) between two normalised boxes.
 */
export function computeIoU(a: Box, b: Box): number {
  const ax0 = a.cx - a.bw / 2;
  const ay0 = a.cy - a.bh / 2;
  const ax1 = a.cx + a.bw / 2;
  const ay1 = a.cy + a.bh / 2;

  const bx0 = b.cx - b.bw / 2;
  const by0 = b.cy - b.bh / 2;
  const bx1 = b.cx + b.bw / 2;
  const by1 = b.cy + b.bh / 2;

  const ix0 = Math.max(ax0, bx0);
  const iy0 = Math.max(ay0, by0);
  const ix1 = Math.min(ax1, bx1);
  const iy1 = Math.min(ay1, by1);

  const iw = Math.max(0, ix1 - ix0);
  const ih = Math.max(0, iy1 - iy0);
  const inter = iw * ih;
  if (inter <= 0) return 0;

  const areaA = a.bw * a.bh;
  const areaB = b.bw * b.bh;
  return inter / (areaA + areaB - inter + EPS);
}

/**
 * Generate candidate boxes on a 0.04 centre grid across bw in [0.40, 0.95] step 0.05.
 */
export function generateCandidateBoxes(
  frameW: number,
  frameH: number,
  aspect: AspectId,
  config: ScanConfig = SCAN_CONFIG
): Box[] {
  const outputAspect = ASPECT_RATIOS[aspect];
  const candidates: Box[] = [];
  const steps = Math.round((config.maxBoxWidth - config.minBoxWidth) / config.boxWidthStep);

  for (let si = 0; si <= steps; si++) {
    const bw = Number((config.minBoxWidth + si * config.boxWidthStep).toFixed(4));
    const bh = computeBoxHeight(bw, frameW, frameH, outputAspect);
    if (bh > 1 + 1e-6) continue;
    const clampedBh = Math.min(1, bh);

    const halfW = bw / 2;
    const halfH = clampedBh / 2;

    const minCx = halfW;
    const maxCx = 1 - halfW;
    const minCy = halfH;
    const maxCy = 1 - halfH;

    // Sample centres on gridStep, ensuring at least the centred position is included
    const cxs: number[] = [];
    const startX = Math.ceil((minCx - 1e-9) / config.gridStep) * config.gridStep;
    for (let cx = startX; cx <= maxCx + 1e-9; cx += config.gridStep) {
      cxs.push(clamp(cx, minCx, maxCx));
    }
    if (cxs.length === 0) cxs.push(0.5);

    const cys: number[] = [];
    const startY = Math.ceil((minCy - 1e-9) / config.gridStep) * config.gridStep;
    for (let cy = startY; cy <= maxCy + 1e-9; cy += config.gridStep) {
      cys.push(clamp(cy, minCy, maxCy));
    }
    if (cys.length === 0) cys.push(0.5);

    for (let yi = 0; yi < cys.length; yi++) {
      const cy = cys[yi];
      for (let xi = 0; xi < cxs.length; xi++) {
        candidates.push({ cx: cxs[xi], cy, bw, bh: clampedBh });
      }
    }
  }

  return candidates;
}

export interface SaliencyIntegrals {
  width: number;
  height: number;
  totalS: number;
  satS: IntegralImage;
  satXS: IntegralImage;
  satYS: IntegralImage;
}

export function buildSaliencyIntegrals(
  saliency: Float32Array,
  width: number,
  height: number
): SaliencyIntegrals {
  const n = width * height;
  const xs = new Float64Array(n);
  const ys = new Float64Array(n);

  for (let y = 0; y < height; y++) {
    const ny = (y + 0.5) / height;
    const row = y * width;
    for (let x = 0; x < width; x++) {
      const idx = row + x;
      const s = saliency[idx];
      xs[idx] = ((x + 0.5) / width) * s;
      ys[idx] = ny * s;
    }
  }

  const satS = buildIntegralImage(saliency, width, height);
  const satXS = buildIntegralImage(xs, width, height);
  const satYS = buildIntegralImage(ys, width, height);
  const totalS = queryIntegralRect(satS, 0, 0, width, height);

  return { width, height, totalS, satS, satXS, satYS };
}

/**
 * Score a single candidate box in O(1) using precomputed saliency integral images.
 */
export function scoreCandidateBox(
  box: Box,
  integrals: SaliencyIntegrals,
  prevBox: Box | null,
  config: ScanConfig = SCAN_CONFIG
): ScoreBreakdown {
  const { width, height, totalS, satS, satXS, satYS } = integrals;
  const x0n = clamp(box.cx - box.bw / 2, 0, 1);
  const y0n = clamp(box.cy - box.bh / 2, 0, 1);
  const x1n = clamp(box.cx + box.bw / 2, 0, 1);
  const y1n = clamp(box.cy + box.bh / 2, 0, 1);

  const px0 = Math.round(x0n * width);
  const py0 = Math.round(y0n * height);
  const px1 = Math.max(px0 + 1, Math.round(x1n * width));
  const py1 = Math.max(py0 + 1, Math.round(y1n * height));

  const areaIn = Math.max(1, (px1 - px0) * (py1 - py0));
  const totalArea = width * height;
  const areaOut = Math.max(1, totalArea - areaIn);

  const sumIn = queryIntegralRect(satS, px0, py0, px1, py1);
  const mass = sumIn / (totalS + EPS);

  const meanIn = sumIn / areaIn;
  const meanOut = Math.max(0, totalS - sumIn) / areaOut;
  const density = meanIn / (meanIn + meanOut + EPS);

  // Ring inside the box edge, thickness = 5% of box width (in pixels)
  const ringPx = Math.max(1, Math.round(config.ringThicknessFrac * (px1 - px0)));
  const ix0 = px0 + ringPx;
  const iy0 = py0 + ringPx;
  const ix1 = px1 - ringPx;
  const iy1 = py1 - ringPx;

  let cutPenalty = 0;
  if (ix1 > ix0 && iy1 > iy0) {
    const innerSum = queryIntegralRect(satS, ix0, iy0, ix1, iy1);
    const innerArea = (ix1 - ix0) * (iy1 - iy0);
    const ringArea = Math.max(1, areaIn - innerArea);
    const ringMean = Math.max(0, sumIn - innerSum) / ringArea;
    cutPenalty = clamp(ringMean / (meanIn + EPS) - 0.8, 0, 1);
  }

  // S-weighted centroid in box-local coords (u, v)
  let thirdsScore = 0;
  if (sumIn > EPS) {
    const sumXS = queryIntegralRect(satXS, px0, py0, px1, py1);
    const sumYS = queryIntegralRect(satYS, px0, py0, px1, py1);
    const centroidX = sumXS / sumIn;
    const centroidY = sumYS / sumIn;

    const u = clamp((centroidX - x0n) / Math.max(EPS, x1n - x0n), 0, 1);
    const v = clamp((centroidY - y0n) / Math.max(EPS, y1n - y0n), 0, 1);

    let minDist = Math.hypot(u - 0.5, v - 0.5) + 0.05;
    for (let i = 0; i < THIRDS_POINTS.length; i++) {
      const [tx, ty] = THIRDS_POINTS[i];
      const d = Math.hypot(u - tx, v - ty);
      if (d < minDist) minDist = d;
    }
    thirdsScore = 1 - clamp(minDist / 0.35, 0, 1);
  }

  const sizeDiff = box.bw - config.preferredBoxWidth;
  const sizePrior = Math.exp(-(sizeDiff * sizeDiff) / (2 * config.preferredBoxSigma * config.preferredBoxSigma));

  // Distance from frame centre normalised to [0, 1]
  const move = clamp(Math.hypot(box.cx - 0.5, box.cy - 0.5) / Math.SQRT1_2, 0, 1);

  const stability = prevBox ? computeIoU(box, prevBox) : 0;

  const w = config.weights;
  const total =
    w.mass * mass +
    w.density * density +
    w.thirds * thirdsScore +
    w.sizePrior * sizePrior +
    w.stability * stability -
    w.cutPenalty * cutPenalty -
    w.move * move;

  return {
    mass,
    density,
    thirdsScore,
    sizePrior,
    stability,
    cutPenalty,
    move,
    total,
  };
}

export interface BestCandidatesOutput {
  best: ScoredCandidate | null;
  alternatives: ScoredCandidate[];
  integrals: SaliencyIntegrals;
}

/**
 * Evaluate all candidate boxes and return the winner plus top-3 diverse alternatives.
 */
export function findBestCandidates(
  saliency: Float32Array,
  width: number,
  height: number,
  aspect: AspectId,
  prevBox: Box | null,
  config: ScanConfig = SCAN_CONFIG
): BestCandidatesOutput {
  const integrals = buildSaliencyIntegrals(saliency, width, height);
  const candidates = generateCandidateBoxes(width, height, aspect, config);

  if (candidates.length === 0 || integrals.totalS <= EPS) {
    return { best: null, alternatives: [], integrals };
  }

  const scored: ScoredCandidate[] = new Array(candidates.length);
  for (let i = 0; i < candidates.length; i++) {
    const box = candidates[i];
    const breakdown = scoreCandidateBox(box, integrals, prevBox, config);
    scored[i] = { box, score: breakdown.total, breakdown };
  }

  scored.sort((a, b) => b.score - a.score);
  const best = scored[0];

  if (!best || best.score < config.minScoreThreshold) {
    return { best: null, alternatives: [], integrals };
  }

  // Pick up to 3 visually distinct alternative boxes (IoU < 0.72 from already selected)
  const alternatives: ScoredCandidate[] = [];
  for (let i = 1; i < scored.length && alternatives.length < 3; i++) {
    const cand = scored[i];
    if (computeIoU(cand.box, best.box) >= 0.72) continue;
    let overlapsAlt = false;
    for (let j = 0; j < alternatives.length; j++) {
      if (computeIoU(cand.box, alternatives[j].box) >= 0.72) {
        overlapsAlt = true;
        break;
      }
    }
    if (!overlapsAlt) {
      alternatives.push(cand);
    }
  }

  return { best, alternatives, integrals };
}
