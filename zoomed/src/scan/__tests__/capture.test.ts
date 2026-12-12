import { describe, expect, it } from 'vitest';
import { aspectsMatch, boxToPixelRect, centeredAspectBox } from '../../camera/cropMath';

describe('capture crop mapping', () => {
  it('maps normalised box to exact pixel rect on portrait still (3024x4032)', () => {
    const rect = boxToPixelRect({ cx: 0.6, cy: 0.4, bw: 0.5, bh: 0.5 }, 3024, 4032);
    expect(rect).toEqual({
      sx: Math.round(0.35 * 3024),
      sy: Math.round(0.15 * 4032),
      sw: Math.round(0.5 * 3024),
      sh: Math.round(0.5 * 4032),
    });
  });

  it('maps normalised box to exact pixel rect on landscape still (4032x3024)', () => {
    const rect = boxToPixelRect({ cx: 0.5, cy: 0.5, bw: 0.4, bh: 0.8 }, 4032, 3024);
    expect(rect).toEqual({
      sx: Math.round(0.3 * 4032),
      sy: Math.round(0.1 * 3024),
      sw: Math.round(0.4 * 4032),
      sh: Math.round(0.8 * 3024),
    });
  });

  it('clamps boxes slightly exceeding bounds safely inside image dimensions', () => {
    const rect = boxToPixelRect({ cx: 0.95, cy: 0.95, bw: 0.4, bh: 0.4 }, 1000, 1000);
    expect(rect.sx + rect.sw).toBeLessThanOrEqual(1000);
    expect(rect.sy + rect.sh).toBeLessThanOrEqual(1000);
    expect(rect.sx).toBeGreaterThanOrEqual(0);
    expect(rect.sy).toBeGreaterThanOrEqual(0);
  });

  it('computes centeredAspectBox accurately for scan-off captures', () => {
    const sq = centeredAspectBox(3000, 4000, '1:1');
    expect(sq.cx).toBe(0.5);
    expect(sq.cy).toBe(0.5);
    expect(sq.bw).toBeCloseTo(1, 5);
    expect(sq.bh).toBeCloseTo(0.75, 5);

    const tall = centeredAspectBox(3000, 4000, '9:16');
    expect(tall.bh).toBeCloseTo(1, 5);
    expect(tall.bw).toBeCloseTo(0.75, 5);
  });

  it('detects rotated/mismatched still aspect ratios via aspectsMatch', () => {
    expect(aspectsMatch(1080, 1440, 3024, 4032)).toBe(true);
    expect(aspectsMatch(1080, 1440, 4032, 3024)).toBe(false);
  });
});
