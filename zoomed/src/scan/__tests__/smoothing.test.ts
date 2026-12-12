import { describe, expect, it } from 'vitest';
import { createSmootherState, stepSmoother } from '../smoothing';
import type { Box } from '../types';

describe('temporal smoothing and hysteresis', () => {
  const boxA: Box = { cx: 0.35, cy: 0.35, bw: 0.5, bh: 0.5 };
  const boxB: Box = { cx: 0.72, cy: 0.72, bw: 0.5, bh: 0.5 }; // low IoU with boxA

  it('does not switch target for a <8% score improvement', () => {
    let state = createSmootherState();
    const first = stepSmoother(state, {
      found: true,
      bestBox: boxA,
      bestScore: 0.5,
      currentTargetRescore: null,
      frameW: 96,
      frameH: 128,
      aspect: '3:4',
    });
    expect(first.springIn).toBe(true);
    expect(first.outputBox).toEqual(boxA);
    state = first.state;

    // 5% better score, still overlaps slightly or 1st scan
    const second = stepSmoother(state, {
      found: true,
      bestBox: boxB,
      bestScore: 0.525, // +5% (< 8%)
      currentTargetRescore: 0.5,
      frameW: 96,
      frameH: 128,
      aspect: '3:4',
    });

    expect(second.switchedTarget).toBe(false);
    expect(second.state.targetBox).toEqual(boxA);
  });

  it('switches immediately when score improvement is >= 8%', () => {
    let state = createSmootherState();
    state = stepSmoother(state, {
      found: true,
      bestBox: boxA,
      bestScore: 0.5,
      currentTargetRescore: null,
      frameW: 96,
      frameH: 128,
      aspect: '3:4',
    }).state;

    const second = stepSmoother(state, {
      found: true,
      bestBox: boxB,
      bestScore: 0.55, // +10% (>= 8%)
      currentTargetRescore: 0.5,
      frameW: 96,
      frameH: 128,
      aspect: '3:4',
    });

    expect(second.switchedTarget).toBe(true);
    expect(second.state.targetBox).toEqual(boxB);
    // Smoothed output moves 25% of the way toward boxB
    expect(second.outputBox!.cx).toBeCloseTo(0.35 + 0.25 * (0.72 - 0.35), 4);
  });

  it('switches after 3 consecutive low-IoU scans even without 8% score jump', () => {
    let state = createSmootherState();
    state = stepSmoother(state, {
      found: true,
      bestBox: boxA,
      bestScore: 0.5,
      currentTargetRescore: null,
      frameW: 96,
      frameH: 128,
      aspect: '3:4',
    }).state;

    for (let i = 1; i <= 2; i++) {
      const step = stepSmoother(state, {
        found: true,
        bestBox: boxB,
        bestScore: 0.51, // +2% (< 8%)
        currentTargetRescore: 0.5,
        frameW: 96,
        frameH: 128,
        aspect: '3:4',
      });
      expect(step.switchedTarget).toBe(false);
      state = step.state;
    }

    const third = stepSmoother(state, {
      found: true,
      bestBox: boxB,
      bestScore: 0.51,
      currentTargetRescore: 0.5,
      frameW: 96,
      frameH: 128,
      aspect: '3:4',
    });
    expect(third.switchedTarget).toBe(true);
    expect(third.state.targetBox).toEqual(boxB);
  });

  it('hides frame only after 5 consecutive not-found scans', () => {
    let state = createSmootherState();
    state = stepSmoother(state, {
      found: true,
      bestBox: boxA,
      bestScore: 0.5,
      currentTargetRescore: null,
      frameW: 96,
      frameH: 128,
      aspect: '3:4',
    }).state;

    for (let i = 1; i <= 4; i++) {
      const step = stepSmoother(state, {
        found: false,
        bestBox: null,
        bestScore: 0,
        currentTargetRescore: null,
        frameW: 96,
        frameH: 128,
        aspect: '3:4',
      });
      expect(step.visible).toBe(true);
      state = step.state;
    }

    const fifth = stepSmoother(state, {
      found: false,
      bestBox: null,
      bestScore: 0,
      currentTargetRescore: null,
      frameW: 96,
      frameH: 128,
      aspect: '3:4',
    });
    expect(fifth.visible).toBe(false);
    expect(fifth.outputBox).toBeNull();
  });
});
