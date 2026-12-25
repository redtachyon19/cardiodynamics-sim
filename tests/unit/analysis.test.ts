import { describe, expect, it } from 'vitest';
import { crossing, detectActionPotentials } from '../../src/analysis/activation.ts';
import { activatedFraction, excitedFraction, planarVelocity, uniformBetween } from '../../src/analysis/metrics.ts';
import { TraceBuffer } from '../../src/analysis/traces.ts';
import { findSingularities, wrapPhase, PHASE_CENTRE } from '../../src/analysis/phase.ts';

describe('threshold crossings', () => {
  it('interpolates only when bracketed', () => {
    expect(crossing(1, 0.4, 2, 0.8, 0.5)).toBeCloseTo(1.25);
    expect(crossing(1, 0.8, 2, 0.4, 0.5)).toBeCloseTo(1.75);
    expect(crossing(1, 0.1, 2, 0.4, 0.5)).toBeNull();
  });
});

describe('action potential detection', () => {
  // Trapezoid: rise 0->1 over [1,2], plateau to 5, fall over [5,7].
  const t = Array.from({ length: 101 }, (_, i) => i / 10);
  const trap = (x: number) => (x < 1 ? 0 : x < 2 ? x - 1 : x < 5 ? 1 : x < 7 ? 1 - (x - 5) / 2 : 0);
  it('measures a known event', () => {
    const [ap, ...rest] = detectActionPotentials(t, t.map(trap), 0.5);
    expect(rest).toHaveLength(0);
    expect(ap.tActivation).toBeCloseTo(1.5, 10);
    expect(ap.apd90).toBeCloseTo(6.8 - 1.1, 10);
    expect(ap.status).toBe('complete');
  });
  it('reports unfinished and small events honestly', () => {
    const cut = t.filter((x) => x <= 6);
    const ap = detectActionPotentials(cut, cut.map(trap), 0.5)[0];
    expect(ap).toMatchObject({ apd90: null, status: 'pending' });
    expect(detectActionPotentials(t, t.map((x) => 0.4 + 0.2 * trap(x)), 0.5)).toHaveLength(0);
    expect(detectActionPotentials(t, t.map(() => NaN), 0.5)).toHaveLength(0);
  });
});

describe('metrics', () => {
  const o = { minDt: 0.1, maxDy: 0.5, uniform: true };
  it('computes a signed planar velocity or explains why not', () => {
    expect(planarVelocity({ x: 1, y: 0, t: 2 }, { x: 5, y: 0, t: 4 }, o).value).toBe(2);
    expect(planarVelocity({ x: 5, y: 0, t: 2 }, { x: 1, y: 0, t: 4 }, o).value).toBe(-2);
    expect(planarVelocity({ x: 1, y: 0, t: null }, { x: 5, y: 0, t: 4 }, o).value).toBeNull();
    expect(planarVelocity({ x: 1, y: 0, t: 4 }, { x: 5, y: 0, t: 4 }, o).value).toBeNull();
    expect(planarVelocity({ x: 1, y: 0, t: 2 }, { x: 5, y: 3, t: 4 }, o).value).toBeNull();
  });
  it('refuses a planar speed across an obstacle or a coupling change', () => {
    const g = { nx: 10, ny: 1, h: 1, n: 10 };
    const D = new Float64Array(10).fill(1);
    const [p, q] = [{ x: 1.5, y: 0.5 }, { x: 8.5, y: 0.5 }];
    expect(uniformBetween(g, D, p, q)).toBe(true);
    D[5] = 0.2;
    expect(uniformBetween(g, D, p, q)).toBe(false);
    expect(uniformBetween(g, D, p, { x: 4.5, y: 0.5 })).toBe(true);
    expect(planarVelocity({ x: 1, y: 0, t: 2 }, { x: 5, y: 0, t: 4 }, { ...o, uniform: false }).value).toBeNull();
  });
  it('uses the active tissue count as denominator', () => {
    expect(excitedFraction([0.6, 0.6, 0.1, 0.9], Uint8Array.of(1, 1, 1, 0), 3, 0.5)).toBeCloseTo(2 / 3);
    expect(activatedFraction([1, 0, 2, 0], 3)).toBeCloseTo(2 / 3);
  });
});

describe('trace buffer', () => {
  it('is bounded, ordered and supports incremental reads', () => {
    const b = new TraceBuffer(2, 3);
    for (let i = 0; i < 5; i++) b.push([i, 10 * i]);
    expect([...b.column(0)]).toEqual([2, 3, 4]);
    expect(b.total).toBe(5);
    expect([...b.rowsSince(3)]).toEqual([3, 30, 4, 40]);
    expect([...b.rowsSince(0)]).toEqual([2, 20, 3, 30, 4, 40]);
    b.blankColumn(1);
    expect(b.column(1)[0]).toBeNaN();
  });
});

describe('phase singularities', () => {
  const g = { nx: 20, ny: 20, h: 1, n: 400 };
  const field = (sign: number) => {
    const u = new Float64Array(400), v = new Float64Array(400);
    for (let c = 0; c < 400; c++) {
      const x = (c % 20) + 0.5 - 10, y = Math.floor(c / 20) + 0.5 - 10;
      u[c] = PHASE_CENTRE.u + 0.05 * x;
      v[c] = PHASE_CENTRE.v + sign * 0.05 * y;
    }
    return { u, v };
  };
  it('wraps to (-pi, pi]', () => {
    expect(wrapPhase(1.5 * Math.PI)).toBeCloseTo(-0.5 * Math.PI);
    expect(wrapPhase(-1.5 * Math.PI)).toBeCloseTo(0.5 * Math.PI);
    expect(wrapPhase(Math.PI)).toBeCloseTo(Math.PI);
  });
  it('finds a constructed vortex with the right position and sign', () => {
    for (const sign of [1, -1]) {
      const { u, v } = field(sign);
      const s = findSingularities(g, new Uint8Array(400).fill(1), u, v);
      expect(s).toEqual([{ x: 10, y: 10, charge: sign }]);
    }
  });
  it('finds none in a uniform or plane field, nor inside an insulator', () => {
    const one = new Uint8Array(400).fill(1);
    const { u, v } = field(1);
    expect(findSingularities(g, one, new Float64Array(400), new Float64Array(400))).toEqual([]);
    expect(findSingularities(g, one, u, u)).toEqual([]);
    const m = Uint8Array.from(one); m[9 * 20 + 9] = 0;
    expect(findSingularities(g, m, u, v)).toEqual([]);
  });
});
