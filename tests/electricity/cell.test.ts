import { describe, expect, it } from 'vitest';
import { cellReferenceError } from '../../scripts/electricity/studies.ts';
import { runCell } from '../../src/electricity/model/cell.ts';
import { BASELINE_PARAMS } from '../../src/electricity/model/types.ts';

describe('single cell against the independent SciPy reference', () => {
  it('agrees and converges at first order in dt', () => {
    const e = [0.01, 0.005, 0.0025, 0.00125].map(cellReferenceError);
    for (let i = 1; i < e.length; i++) {
      const order = Math.log2(e[i - 1].u / e[i].u);
      expect(order).toBeGreaterThan(0.9);
      expect(order).toBeLessThan(1.1);
    }
    expect(e[1].u).toBeLessThan(0.01);
    expect(e[3].u).toBeLessThan(0.0025);
  });
  it('responds less to a second pulse that arrives before recovery', () => {
    const peakAfter = (gap: number) => {
      const r = runCell(BASELINE_PARAMS, [{ start: 0, duration: 1, amplitude: 0.3 }, { start: gap, duration: 1, amplitude: 0.3 }],
        { dt: 0.005, tEnd: 120, sampleEvery: 20 });
      return Math.max(...r.u.filter((_, i) => r.t[i] >= gap));
    };
    expect(peakAfter(80)).toBeGreaterThan(0.9);
    expect(peakAfter(28)).toBeLessThan(0.4);
  });
});
