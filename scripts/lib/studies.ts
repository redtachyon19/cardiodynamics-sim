/** Numerical studies shared by the test suite and scripts/validate.ts. */
import { SimulationEngine } from '../../src/simulation/engine.ts';
import { runCell } from '../../src/simulation/cell.ts';
import { buildTissue, makeGrid, sampledPosition, cellX, cellY } from '../../src/simulation/grid.ts';
import { buildConductance } from '../../src/simulation/diffusion.ts';
import { BASELINE_PARAMS, type ExperimentConfig } from '../../src/simulation/types.ts';
import { detectActionPotentials } from '../../src/analysis/activation.ts';
import { diffuse, smallConfig, stripConfig } from '../../tests/helpers.ts';
import cellRef from '../../tests/fixtures/cell_reference.json' with { type: 'json' };
import tissueRef from '../../tests/fixtures/tissue_reference.json' with { type: 'json' };

/** Error against cos(pi x/L) cos(pi y/L) exp(-2 D pi² t / L²), dt proportional to h². */
export function heatEquationError(n: number) {
  const L = 10, D = 1, t = 4;
  const cfg = smallConfig({ domain: { Lx: L, Ly: L }, grid: { nx: n, ny: n }, D, probes: [] });
  const g = makeGrid(cfg);
  const cond = buildConductance(g, buildTissue(cfg, g));
  const steps = Math.round(t / (0.1 * g.h * g.h));
  const exact = (time: number) => Float64Array.from({ length: g.n }, (_, c) =>
    Math.cos((Math.PI * cellX(g, c % n)) / L) * Math.cos((Math.PI * cellY(g, Math.floor(c / n))) / L) *
    Math.exp((-2 * D * Math.PI ** 2 * time) / L ** 2));
  const u = diffuse(g, cond, exact(0), t / steps, steps);
  const ref = exact(t);
  let s2 = 0, max = 0;
  u.forEach((x, c) => { const e = Math.abs(x - ref[c]); s2 += e * e; max = Math.max(max, e); });
  return { n, h: g.h, dt: t / steps, l2: Math.sqrt(s2 / g.n), max };
}

/** Maximum error of the Euler cell solver at the reference sample times. */
export function cellReferenceError(dt: number) {
  const r = runCell(BASELINE_PARAMS, cellRef.pulses, { dt, tEnd: 120, sampleEvery: Math.round(0.5 / dt) });
  let u = 0, v = 0;
  cellRef.t.forEach((_, i) => {
    u = Math.max(u, Math.abs(r.u[i] - cellRef.u[i]));
    v = Math.max(v, Math.abs(r.v[i] - cellRef.v[i]));
  });
  return { dt, u, v };
}

/** Same geometry as tissue() in scripts/reference_solver.py. */
export const tissueReferenceConfig = (maxDt: number): ExperimentConfig => smallConfig({
  domain: { Lx: 12.8, Ly: 9.6 }, grid: { nx: 32, ny: 24 },
  regions: [
    { id: 's', kind: 'coupling', D: 0.3, shape: { type: 'rect', x0: 5, y0: 0, x1: 8, y1: 4 } },
    { id: 'o', kind: 'insulator', shape: { type: 'ellipse', cx: 7, cy: 6.4, rx: 1.5, ry: 1.5 } },
  ],
  stimuli: [{ id: 'S1', shape: { type: 'rect', x0: 0, y0: 0, x1: 1.2, y1: 6 }, amplitude: 1.2, start: 0, duration: 1 }],
  time: { maxDt, sampleInterval: 0.1, tEnd: 30 }, probes: [],
});

/** Maximum and RMS difference to the adaptive reference over all cells and sample times. */
export function tissueReferenceError(maxDt: number) {
  const e = new SimulationEngine(tissueReferenceConfig(maxDt));
  let u = 0, v = 0, s2 = 0, n = 0;
  tissueRef.t.forEach((t, k) => {
    e.runTo(t);
    for (let c = 0; c < e.grid.n; c++) {
      const d = e.u[c] - tissueRef.u[k][c];
      u = Math.max(u, Math.abs(d));
      v = Math.max(v, Math.abs(e.v[c] - tissueRef.v[k][c]));
      s2 += d * d; n++;
    }
  });
  return { dt: e.dt, u, v, rmsU: Math.sqrt(s2 / n) };
}

/** Distance in x between the cells sampled by probes A and B. */
export const separation = (e: SimulationEngine): number => {
  const [a, b] = e.probes.map((p) => sampledPosition(e.grid, p.x, p.y).x);
  return b - a;
};

/** Probe pair speed and APD90 of a planar wave at a given resolution. */
export function planarRun(h: number, maxDt: number) {
  const e = new SimulationEngine(stripConfig(h, maxDt));
  e.runTo(60);
  const tA = e.probeActivation('A')!, tB = e.probeActivation('B')!;
  const ap = detectActionPotentials(e.traces.column(0), e.traces.column(3), 0.5)[0];
  return { h, dt: e.dt, tA, tB, cv: separation(e) / (tB - tA), apd90: ap.apd90!, finalExcited: e.excitedFraction() };
}
