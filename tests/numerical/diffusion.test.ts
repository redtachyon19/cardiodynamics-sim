import { describe, expect, it } from 'vitest';
import { buildTissue, makeGrid, locate } from '../../src/simulation/grid.ts';
import { applyDiffusion, buildConductance } from '../../src/simulation/diffusion.ts';
import { mulberry32 } from '../../src/simulation/rng.ts';
import type { ExperimentConfig } from '../../src/simulation/types.ts';
import { heatEquationError } from '../../scripts/lib/studies.ts';
import { diffuse, maxAbsDiff, smallConfig, sum } from '../helpers.ts';

const setup = (o: Partial<ExperimentConfig> = {}) => {
  const cfg = smallConfig(o);
  const g = makeGrid(cfg);
  const tissue = buildTissue(cfg, g);
  return { g, tissue, cond: buildConductance(g, tissue) };
};
const hetero: Partial<ExperimentConfig> = { regions: [
  { id: 's', kind: 'coupling', D: 0.2, shape: { type: 'rect', x0: 2, y0: 0, x1: 5, y1: 4 } },
  { id: 'o', kind: 'insulator', shape: { type: 'ellipse', cx: 8, cy: 3, rx: 1.6, ry: 1.6 } },
] };

describe('pure diffusion', () => {
  it('keeps a uniform field uniform', () => {
    const { g, tissue, cond } = setup(hetero);
    const u0 = Float64Array.from(tissue.mask, (m) => 0.7 * m);
    expect(maxAbsDiff(diffuse(g, cond, u0, 0.02, 500), u0)).toBe(0);
  });
  it('conserves the integral with heterogeneity and an obstacle', () => {
    const { g, tissue, cond } = setup(hetero);
    const r = mulberry32(3);
    const u0 = Float64Array.from(tissue.mask, (m) => m * r());
    const u = diffuse(g, cond, u0, 0.02, 2000);
    expect(Math.abs(sum(u) - sum(u0)) / sum(u0)).toBeLessThan(1e-13);
    u.forEach((x, c) => { if (!tissue.mask[c]) expect(x).toBe(0); });
  });
  it('spreads a centred perturbation symmetrically', () => {
    const { g, cond } = setup({ domain: { Lx: 8.4, Ly: 8.4 }, grid: { nx: 21, ny: 21 }, probes: [] });
    const u0 = new Float64Array(g.n);
    u0[10 * 21 + 10] = 1;
    const u = diffuse(g, cond, u0, 0.02, 60);
    for (let j = 0; j < 21; j++) for (let i = 0; i < 21; i++) {
      const c = u[j * 21 + i];
      expect(c).toBeCloseTo(u[j * 21 + 20 - i], 15);
      expect(c).toBeCloseTo(u[(20 - j) * 21 + i], 15);
      expect(c).toBeCloseTo(u[i * 21 + j], 15);
    }
  });
  it('does not leak through an insulating wall or wrap around the domain', () => {
    const { g, cond } = setup({ regions: [{ id: 'w', kind: 'insulator', shape: { type: 'rect', x0: 6, y0: 0, x1: 6.8, y1: 6.4 } }] });
    const u0 = new Float64Array(g.n);
    u0[locate(g, 0.1, 3)] = 1; // on the left edge: periodic wrapping would reach the right side
    const u = diffuse(g, cond, u0, 0.02, 3000);
    for (let c = 0; c < g.n; c++) if ((c % g.nx + 0.5) * g.h > 6) expect(u[c]).toBe(0);
  });
  it('is a symmetric operator: <w, L u> = <u, L w>', () => {
    const { g, tissue, cond } = setup(hetero);
    const r = mulberry32(9);
    const a = Float64Array.from(tissue.mask, () => r());
    const b = Float64Array.from(tissue.mask, () => r());
    const La = new Float64Array(g.n), Lb = new Float64Array(g.n);
    applyDiffusion(g, cond, a, La);
    applyDiffusion(g, cond, b, Lb);
    const dot = (x: Float64Array, y: Float64Array) => x.reduce((s, xi, i) => s + xi * y[i], 0);
    expect(dot(b, La)).toBeCloseTo(dot(a, Lb), 9);
  });
  it('converges at second order to the analytic Neumann solution', () => {
    const e = [16, 32, 64].map((n) => heatEquationError(n));
    for (let i = 1; i < e.length; i++) {
      expect(Math.log2(e[i - 1].l2 / e[i].l2)).toBeGreaterThan(1.95);
      expect(Math.log2(e[i - 1].max / e[i].max)).toBeGreaterThan(1.9);
    }
    expect(e[2].max).toBeLessThan(1e-3);
  });
});
