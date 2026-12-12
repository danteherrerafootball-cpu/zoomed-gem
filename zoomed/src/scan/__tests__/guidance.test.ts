import { describe, expect, it } from 'vitest';
import { computeGuidance } from '../guidance';
import type { Box } from '../types';

describe('computeGuidance', () => {
  const cases: Array<{
    name: string;
    box: Box | null;
    zooms: number[];
    expectedText: string;
    expectedDir: string;
    expectedReady: boolean;
    expectedZoom: number | null;
  }> = [
    {
      name: 'nothing found when box is null',
      box: null,
      zooms: [1, 2, 3],
      expectedText: 'Nothing stands out. Try moving closer.',
      expectedDir: 'none',
      expectedReady: false,
      expectedZoom: null,
    },
    {
      name: 'box above centre -> move up',
      box: { cx: 0.52, cy: 0.32, bw: 0.6, bh: 0.6 },
      zooms: [],
      expectedText: 'Move your phone up',
      expectedDir: 'up',
      expectedReady: false,
      expectedZoom: null,
    },
    {
      name: 'box below centre -> move down',
      box: { cx: 0.48, cy: 0.72, bw: 0.6, bh: 0.6 },
      zooms: [],
      expectedText: 'Move your phone down',
      expectedDir: 'down',
      expectedReady: false,
      expectedZoom: null,
    },
    {
      name: 'box left of centre -> move left',
      box: { cx: 0.30, cy: 0.52, bw: 0.6, bh: 0.6 },
      zooms: [],
      expectedText: 'Move your phone left',
      expectedDir: 'left',
      expectedReady: false,
      expectedZoom: null,
    },
    {
      name: 'box right of centre -> move right',
      box: { cx: 0.71, cy: 0.49, bw: 0.55, bh: 0.55 },
      zooms: [],
      expectedText: 'Move your phone right',
      expectedDir: 'right',
      expectedReady: false,
      expectedZoom: null,
    },
    {
      name: 'centred but small with no zoom -> Step closer',
      box: { cx: 0.51, cy: 0.49, bw: 0.42, bh: 0.42 },
      zooms: [],
      expectedText: 'Step closer',
      expectedDir: 'closer',
      expectedReady: false,
      expectedZoom: null,
    },
    {
      name: 'centred and small with 2x/3x zoom available -> suggests nearest chip (2x for bw=0.45)',
      box: { cx: 0.50, cy: 0.51, bw: 0.45, bh: 0.45 },
      zooms: [1, 2, 3, 5],
      expectedText: 'Zoom in 2x',
      expectedDir: 'zoom',
      expectedReady: false,
      expectedZoom: 2,
    },
    {
      name: 'centred and very small with zoom -> suggests 3x for bw=0.35',
      box: { cx: 0.50, cy: 0.50, bw: 0.35, bh: 0.35 },
      zooms: [1, 2, 3, 5],
      expectedText: 'Zoom in 3x',
      expectedDir: 'zoom',
      expectedReady: false,
      expectedZoom: 3,
    },
    {
      name: 'centred within 6% and good size -> Hold it. Shoot. (ready)',
      box: { cx: 0.53, cy: 0.47, bw: 0.62, bh: 0.62 },
      zooms: [1, 2, 3],
      expectedText: 'Hold it. Shoot.',
      expectedDir: 'ready',
      expectedReady: true,
      expectedZoom: null,
    },
    {
      name: 'between 6% and 7% offset -> Hold it. Shoot. but isReady false',
      box: { cx: 0.565, cy: 0.50, bw: 0.62, bh: 0.62 },
      zooms: [],
      expectedText: 'Hold it. Shoot.',
      expectedDir: 'ready',
      expectedReady: false,
      expectedZoom: null,
    },
  ];

  for (const tc of cases) {
    it(tc.name, () => {
      const res = computeGuidance(tc.box, tc.zooms);
      expect(res.text).toBe(tc.expectedText);
      expect(res.direction).toBe(tc.expectedDir);
      expect(res.isReady).toBe(tc.expectedReady);
      expect(res.suggestedZoom).toBe(tc.expectedZoom);
    });
  }
});
