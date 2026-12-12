/// <reference lib="webworker" />

import { findBestCandidates, scoreCandidateBox } from './candidates';
import { SCAN_CONFIG } from './config';
import { computeSaliency } from './saliency';
import { createSmootherState, stepSmoother, type SmootherState } from './smoothing';
import type { AspectId, WorkerRequest, WorkerScanResponse } from './types';

let smoother: SmootherState = createSmootherState();
let lastAspect: AspectId | null = null;

self.onmessage = (event: MessageEvent<WorkerRequest>) => {
  const msg = event.data;
  if (msg.type === 'reset') {
    smoother = createSmootherState();
    lastAspect = null;
    return;
  }

  const t0 = performance.now();
  if (msg.resetSmoothing || (lastAspect !== null && lastAspect !== msg.aspect)) {
    smoother = createSmootherState();
  }
  lastAspect = msg.aspect;

  const rgba = new Uint8ClampedArray(msg.buffer);
  const { width, height, aspect, includeSaliency } = msg;

  const sal = computeSaliency(rgba, width, height, SCAN_CONFIG);

  if (!sal.found) {
    const stepped = stepSmoother(
      smoother,
      {
        found: false,
        bestBox: null,
        bestScore: 0,
        currentTargetRescore: null,
        frameW: width,
        frameH: height,
        aspect,
      },
      SCAN_CONFIG
    );
    smoother = stepped.state;

    const response: WorkerScanResponse = {
      type: 'result',
      id: msg.id,
      springIn: false,
      result: {
        found: stepped.visible,
        box: stepped.outputBox,
        score: 0,
        breakdown: null,
        alternatives: [],
        saliency: includeSaliency ? sal.map : undefined,
        saliencyWidth: includeSaliency ? width : undefined,
        saliencyHeight: includeSaliency ? height : undefined,
        elapsedMs: performance.now() - t0,
      },
    };

    const transfer: Transferable[] = [];
    if (includeSaliency && sal.map.buffer) {
      transfer.push(sal.map.buffer);
    }
    self.postMessage(response, transfer);
    return;
  }

  const { best, alternatives, integrals } = findBestCandidates(
    sal.map,
    width,
    height,
    aspect,
    smoother.targetBox,
    SCAN_CONFIG
  );

  let currentTargetRescore: number | null = null;
  if (smoother.targetBox && best) {
    currentTargetRescore = scoreCandidateBox(
      smoother.targetBox,
      integrals,
      smoother.targetBox,
      SCAN_CONFIG
    ).total;
  }

  const stepped = stepSmoother(
    smoother,
    {
      found: best !== null,
      bestBox: best ? best.box : null,
      bestScore: best ? best.score : 0,
      currentTargetRescore,
      frameW: width,
      frameH: height,
      aspect,
    },
    SCAN_CONFIG
  );
  smoother = stepped.state;

  const response: WorkerScanResponse = {
    type: 'result',
    id: msg.id,
    springIn: stepped.springIn,
    result: {
      found: stepped.visible,
      box: stepped.outputBox,
      score: best ? best.score : 0,
      breakdown: best ? best.breakdown : null,
      alternatives,
      saliency: includeSaliency ? sal.map : undefined,
      saliencyWidth: includeSaliency ? width : undefined,
      saliencyHeight: includeSaliency ? height : undefined,
      elapsedMs: performance.now() - t0,
    },
  };

  const transfer: Transferable[] = [];
  if (includeSaliency && sal.map.buffer) {
    transfer.push(sal.map.buffer);
  }
  self.postMessage(response, transfer);
};
