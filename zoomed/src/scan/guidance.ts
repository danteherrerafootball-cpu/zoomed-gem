import type { Box, GuidanceResult } from './types';

const OFFSET_THRESHOLD = 0.07;
const READY_THRESHOLD = 0.06;
const SMALL_BOX_THRESHOLD = 0.5;

/**
 * Pure guidance generator per spec §5.3.
 * Computes the direction text, ready flag, and optional suggested zoom chip.
 */
export function computeGuidance(
  box: Box | null,
  availableZooms: number[] = []
): GuidanceResult {
  if (!box) {
    return {
      text: 'Nothing stands out. Try moving closer.',
      direction: 'none',
      isReady: false,
      suggestedZoom: null,
    };
  }

  const dx = box.cx - 0.5;
  const dy = box.cy - 0.5;
  const absX = Math.abs(dx);
  const absY = Math.abs(dy);

  // Suggest zoom chip when box is small and hardware zoom chips > 1x exist
  const zoomChipsAbove1 = availableZooms.filter((z) => z > 1.05);
  let suggestedZoom: number | null = null;
  if (box.bw < SMALL_BOX_THRESHOLD && zoomChipsAbove1.length > 0) {
    const idealZoom = 1 / Math.max(0.1, box.bw);
    let nearest = zoomChipsAbove1[0];
    let bestDist = Math.abs(nearest - idealZoom);
    for (let i = 1; i < zoomChipsAbove1.length; i++) {
      const d = Math.abs(zoomChipsAbove1[i] - idealZoom);
      if (d < bestDist) {
        bestDist = d;
        nearest = zoomChipsAbove1[i];
      }
    }
    suggestedZoom = nearest;
  }

  // 1. Pick the axis with the larger |offset|, only if it exceeds 0.07
  if (absX > OFFSET_THRESHOLD || absY > OFFSET_THRESHOLD) {
    if (absY >= absX) {
      if (dy < 0) {
        return { text: 'Move your phone up', direction: 'up', isReady: false, suggestedZoom };
      }
      return { text: 'Move your phone down', direction: 'down', isReady: false, suggestedZoom };
    }
    if (dx < 0) {
      return { text: 'Move your phone left', direction: 'left', isReady: false, suggestedZoom };
    }
    return { text: 'Move your phone right', direction: 'right', isReady: false, suggestedZoom };
  }

  // 2. Both offsets within 0.07 and box is small
  if (box.bw < SMALL_BOX_THRESHOLD) {
    if (suggestedZoom !== null) {
      return {
        text: `Zoom in ${suggestedZoom}x`,
        direction: 'zoom',
        isReady: false,
        suggestedZoom,
      };
    }
    return {
      text: 'Step closer',
      direction: 'closer',
      isReady: false,
      suggestedZoom: null,
    };
  }

  // 3. Centred and good size -> Ready
  const isReady = absX <= READY_THRESHOLD && absY <= READY_THRESHOLD;
  return {
    text: 'Hold it. Shoot.',
    direction: 'ready',
    isReady,
    suggestedZoom: null,
  };
}
