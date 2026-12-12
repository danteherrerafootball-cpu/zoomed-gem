export type AspectId = '3:4' | '4:5' | '1:1' | '9:16';

export const ASPECT_RATIOS: Record<AspectId, number> = {
  '3:4': 3 / 4,
  '4:5': 4 / 5,
  '1:1': 1,
  '9:16': 9 / 16,
};

export const ASPECT_ORDER: AspectId[] = ['3:4', '4:5', '1:1', '9:16'];

/**
 * Normalised bounding box in [0, 1] relative to the video / image frame.
 * (cx, cy) is the box centre; (bw, bh) are width and height fractions.
 */
export interface Box {
  cx: number;
  cy: number;
  bw: number;
  bh: number;
}

export interface ScoreBreakdown {
  mass: number;
  density: number;
  thirdsScore: number;
  sizePrior: number;
  stability: number;
  cutPenalty: number;
  move: number;
  total: number;
}

export interface ScoredCandidate {
  box: Box;
  score: number;
  breakdown: ScoreBreakdown;
}

export interface ScanConfig {
  shortSidePx: number;
  scanIntervalMs: number;
  minSaliencyMax: number;
  minSaliencyStd: number;
  minScoreThreshold: number;
  minBoxWidth: number;
  maxBoxWidth: number;
  boxWidthStep: number;
  gridStep: number;
  preferredBoxWidth: number;
  preferredBoxSigma: number;
  ringThicknessFrac: number;
  emaAlpha: number;
  hysteresisScoreRatio: number;
  hysteresisLowIouThreshold: number;
  hysteresisLowIouScans: number;
  notFoundHideScans: number;
  weights: {
    mass: number;
    density: number;
    thirds: number;
    sizePrior: number;
    stability: number;
    cutPenalty: number;
    move: number;
  };
}

export interface ScanResult {
  found: boolean;
  box: Box | null;
  score: number;
  breakdown: ScoreBreakdown | null;
  alternatives: ScoredCandidate[];
  /** Optional raw saliency map in [0, 1] sent when debug overlay is active */
  saliency?: Float32Array;
  saliencyWidth?: number;
  saliencyHeight?: number;
  elapsedMs: number;
}

export interface GuidanceResult {
  text: string;
  direction: 'up' | 'down' | 'left' | 'right' | 'closer' | 'zoom' | 'ready' | 'none';
  isReady: boolean;
  suggestedZoom: number | null;
}

export interface WorkerScanRequest {
  type: 'scan';
  id: number;
  buffer: ArrayBuffer;
  width: number;
  height: number;
  aspect: AspectId;
  includeSaliency: boolean;
  resetSmoothing?: boolean;
}

export interface WorkerResetRequest {
  type: 'reset';
}

export type WorkerRequest = WorkerScanRequest | WorkerResetRequest;

export interface WorkerScanResponse {
  type: 'result';
  id: number;
  result: ScanResult;
  springIn: boolean;
}
