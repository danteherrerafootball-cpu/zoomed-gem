import { describe, expect, it } from 'vitest';
import { buildIntegralImage, queryIntegralRect } from '../integral';

function bruteForceSum(
  arr: Float32Array,
  width: number,
  x0: number,
  y0: number,
  x1: number,
  y1: number
): number {
  let sum = 0;
  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < x1; x++) {
      sum += arr[y * width + x];
    }
  }
  return sum;
}

describe('integral image (summed-area table)', () => {
  it('matches brute-force rectangle sums across random grids and queries', () => {
    const width = 37;
    const height = 51;
    const values = new Float32Array(width * height);

    // Deterministic LCG PRNG
    let seed = 1337;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 0xffffffff;
    };

    for (let i = 0; i < values.length; i++) {
      values[i] = rand() * 10;
    }

    const sat = buildIntegralImage(values, width, height);

    for (let t = 0; t < 150; t++) {
      const x0 = Math.floor(rand() * width);
      const y0 = Math.floor(rand() * height);
      const x1 = x0 + Math.floor(rand() * (width - x0 + 1));
      const y1 = y0 + Math.floor(rand() * (height - y0 + 1));

      const fast = queryIntegralRect(sat, x0, y0, x1, y1);
      const expected = bruteForceSum(values, width, x0, y0, x1, y1);
      expect(fast).toBeCloseTo(expected, 5);
    }
  });

  it('clamps out-of-bounds queries safely and returns 0 for empty rectangles', () => {
    const values = new Float32Array([1, 2, 3, 4]);
    const sat = buildIntegralImage(values, 2, 2);

    expect(queryIntegralRect(sat, -5, -5, 10, 10)).toBeCloseTo(10, 6);
    expect(queryIntegralRect(sat, 1, 1, 1, 2)).toBe(0);
    expect(queryIntegralRect(sat, 2, 0, 1, 2)).toBe(0);
  });
});
