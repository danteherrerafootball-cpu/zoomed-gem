import { ASPECT_RATIOS, type AspectId, type Box } from '../scan/types';

export interface PixelRect {
  sx: number;
  sy: number;
  sw: number;
  sh: number;
}

/**
 * Convert a normalised box in [0, 1] to integer pixel coordinates clamped to [0, width] x [0, height].
 */
export function boxToPixelRect(box: Box, width: number, height: number): PixelRect {
  const rawSx = Math.round((box.cx - box.bw / 2) * width);
  const rawSy = Math.round((box.cy - box.bh / 2) * height);
  const rawSw = Math.round(box.bw * width);
  const rawSh = Math.round(box.bh * height);

  const sx = Math.max(0, Math.min(width - 1, rawSx));
  const sy = Math.max(0, Math.min(height - 1, rawSy));
  const sw = Math.max(1, Math.min(width - sx, rawSw));
  const sh = Math.max(1, Math.min(height - sy, rawSh));

  return { sx, sy, sw, sh };
}

/**
 * Compute the largest centred box inside a frame (width x height) matching the selected aspect ratio.
 * Used when the shutter is pressed while Scan is OFF.
 */
export function centeredAspectBox(width: number, height: number, aspect: AspectId): Box {
  const targetA = ASPECT_RATIOS[aspect];
  const frameA = width / height;
  if (frameA > targetA) {
    // Frame is wider than target aspect: constrain width
    const bw = targetA / frameA;
    return { cx: 0.5, cy: 0.5, bw, bh: 1 };
  }
  // Frame is taller than target aspect: constrain height
  const bh = frameA / targetA;
  return { cx: 0.5, cy: 0.5, bw: 1, bh };
}

/**
 * Check whether a captured still's aspect ratio matches the live preview aspect within tolerance (default 2%).
 */
export function aspectsMatch(
  previewW: number,
  previewH: number,
  stillW: number,
  stillH: number,
  tolerance = 0.02
): boolean {
  if (previewW <= 0 || previewH <= 0 || stillW <= 0 || stillH <= 0) return false;
  const previewA = previewW / previewH;
  const stillA = stillW / stillH;
  return Math.abs(stillA - previewA) / previewA <= tolerance;
}
