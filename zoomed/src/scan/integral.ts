/**
 * Summed-area table (integral image) with (width + 1) x (height + 1) padding
 * so any rectangle query [x0, y0, x1, y1) executes in O(1) without branches.
 */
export interface IntegralImage {
  width: number;
  height: number;
  stride: number;
  data: Float64Array;
}

export function buildIntegralImage(
  values: Float32Array | Float64Array | number[],
  width: number,
  height: number
): IntegralImage {
  const stride = width + 1;
  const data = new Float64Array(stride * (height + 1));

  for (let y = 0; y < height; y++) {
    let rowSum = 0;
    const srcRow = y * width;
    const dstRow = (y + 1) * stride;
    const prevRow = y * stride;
    for (let x = 0; x < width; x++) {
      rowSum += values[srcRow + x];
      data[dstRow + x + 1] = data[prevRow + x + 1] + rowSum;
    }
  }

  return { width, height, stride, data };
}

/**
 * Returns the sum over the integer pixel rectangle x in [x0, x1), y in [y0, y1).
 * Coordinates are clamped to [0, width] and [0, height].
 */
export function queryIntegralRect(
  sat: IntegralImage,
  x0: number,
  y0: number,
  x1: number,
  y1: number
): number {
  const cx0 = Math.max(0, Math.min(sat.width, Math.floor(x0)));
  const cy0 = Math.max(0, Math.min(sat.height, Math.floor(y0)));
  const cx1 = Math.max(cx0, Math.min(sat.width, Math.floor(x1)));
  const cy1 = Math.max(cy0, Math.min(sat.height, Math.floor(y1)));

  if (cx1 <= cx0 || cy1 <= cy0) return 0;

  const s = sat.stride;
  const d = sat.data;
  return d[cy1 * s + cx1] - d[cy0 * s + cx1] - d[cy1 * s + cx0] + d[cy0 * s + cx0];
}
