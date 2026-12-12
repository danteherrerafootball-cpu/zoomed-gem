import type { ScanConfig } from './types';

/**
 * Tunable composition and smoothing constants for the Zoomed scan engine.
 * Adjust these first when calibrating on a real phone with `?debug=1`.
 */
export const SCAN_CONFIG: ScanConfig = {
  shortSidePx: 96,
  scanIntervalMs: 120, // ~8 Hz
  minSaliencyMax: 0.08,
  minSaliencyStd: 0.03,
  minScoreThreshold: 0.14,
  minBoxWidth: 0.4,
  maxBoxWidth: 0.95,
  boxWidthStep: 0.05,
  gridStep: 0.04,
  preferredBoxWidth: 0.62,
  preferredBoxSigma: 0.15,
  ringThicknessFrac: 0.05,
  emaAlpha: 0.25,
  hysteresisScoreRatio: 1.08,
  hysteresisLowIouThreshold: 0.5,
  hysteresisLowIouScans: 3,
  notFoundHideScans: 5,
  weights: {
    mass: 0.28,
    density: 0.22,
    thirds: 0.20,
    sizePrior: 0.15,
    stability: 0.06,
    cutPenalty: 0.25,
    move: 0.10,
  },
};
