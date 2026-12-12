import { computeBoxHeight, computeIoU } from './candidates';
import { SCAN_CONFIG } from './config';
import { ASPECT_RATIOS, type AspectId, type Box, type ScanConfig } from './types';

export interface SmootherState {
  /** Current committed target box (subject to hysteresis) */
  targetBox: Box | null;
  /** EMA-smoothed output box */
  smoothedBox: Box | null;
  lowIouStreak: number;
  notFoundStreak: number;
}

export function createSmootherState(): SmootherState {
  return {
    targetBox: null,
    smoothedBox: null,
    lowIouStreak: 0,
    notFoundStreak: 0,
  };
}

export interface SmootherInput {
  found: boolean;
  bestBox: Box | null;
  bestScore: number;
  /** Re-scored value of state.targetBox on the current frame */
  currentTargetRescore: number | null;
  frameW: number;
  frameH: number;
  aspect: AspectId;
}

export interface SmootherStepResult {
  state: SmootherState;
  outputBox: Box | null;
  visible: boolean;
  springIn: boolean;
  switchedTarget: boolean;
}

/**
 * Apply hysteresis + EMA smoothing per spec §6.5.
 */
export function stepSmoother(
  prev: SmootherState,
  input: SmootherInput,
  config: ScanConfig = SCAN_CONFIG
): SmootherStepResult {
  const { found, bestBox, bestScore, currentTargetRescore, frameW, frameH, aspect } = input;

  if (!found || !bestBox) {
    const nextNotFound = prev.notFoundStreak + 1;
    if (nextNotFound >= config.notFoundHideScans) {
      return {
        state: {
          targetBox: null,
          smoothedBox: null,
          lowIouStreak: 0,
          notFoundStreak: nextNotFound,
        },
        outputBox: null,
        visible: false,
        springIn: false,
        switchedTarget: false,
      };
    }

    return {
      state: {
        ...prev,
        notFoundStreak: nextNotFound,
      },
      outputBox: prev.smoothedBox,
      visible: prev.smoothedBox !== null,
      springIn: false,
      switchedTarget: false,
    };
  }

  // First detection (or re-appearing after hide): spring in immediately
  if (!prev.targetBox || !prev.smoothedBox) {
    return {
      state: {
        targetBox: bestBox,
        smoothedBox: bestBox,
        lowIouStreak: 0,
        notFoundStreak: 0,
      },
      outputBox: bestBox,
      visible: true,
      springIn: true,
      switchedTarget: true,
    };
  }

  const iou = computeIoU(prev.targetBox, bestBox);
  const nextLowIouStreak =
    iou < config.hysteresisLowIouThreshold ? prev.lowIouStreak + 1 : 0;

  const rescore = currentTargetRescore ?? 0;
  const meetsScoreJump =
    rescore > 0
      ? bestScore >= rescore * config.hysteresisScoreRatio
      : bestScore > rescore + (config.hysteresisScoreRatio - 1);

  const shouldSwitch = meetsScoreJump || nextLowIouStreak >= config.hysteresisLowIouScans;

  const nextTarget = shouldSwitch ? bestBox : prev.targetBox;
  const resetLowStreak = shouldSwitch ? 0 : nextLowIouStreak;

  // EMA on (cx, cy, bw) with exact bh recomputed for the active aspect ratio
  const alpha = config.emaAlpha;
  const cx = prev.smoothedBox.cx + alpha * (nextTarget.cx - prev.smoothedBox.cx);
  const cy = prev.smoothedBox.cy + alpha * (nextTarget.cy - prev.smoothedBox.cy);
  const bw = prev.smoothedBox.bw + alpha * (nextTarget.bw - prev.smoothedBox.bw);
  const bh = Math.min(1, computeBoxHeight(bw, frameW, frameH, ASPECT_RATIOS[aspect]));

  const smoothedBox: Box = {
    cx: Math.max(bw / 2, Math.min(1 - bw / 2, cx)),
    cy: Math.max(bh / 2, Math.min(1 - bh / 2, cy)),
    bw,
    bh,
  };

  return {
    state: {
      targetBox: nextTarget,
      smoothedBox,
      lowIouStreak: resetLowStreak,
      notFoundStreak: 0,
    },
    outputBox: smoothedBox,
    visible: true,
    springIn: false,
    switchedTarget: shouldSwitch,
  };
}
