import type { ExperimentConfig } from '../src/simulation/types.ts';
import { presetById } from '../src/simulation/presets/index.ts';
import type { Grid } from '../src/simulation/grid.ts';
import { applyDiffusion, type Conductance } from '../src/simulation/diffusion.ts';

/** Small, fast variant of the planar preset; override what a test needs. */
export function smallConfig(o: Partial<ExperimentConfig> = {}): ExperimentConfig {
  return {
    ...presetById('planar'),
    domain: { Lx: 12.8, Ly: 6.4 },
    grid: { nx: 32, ny: 16 },
    stimuli: [{ id: 'S1', shape: { type: 'rect', x0: 0, y0: 0, x1: 2, y1: 6.4 }, amplitude: 1.2, start: 0, duration: 1 }],
    probes: [{ id: 'A', x: 3, y: 3 }, { id: 'B', x: 11, y: 3 }],
    lead: { a: { x: 0, y: 3.2, z: 4 }, b: { x: 12.8, y: 3.2, z: 4 } },
    ...o,
  };
}

/** Planar wave in a strip: identical physics to the full sheet, far fewer cells. */
export function stripConfig(h: number, maxDt: number, o: Partial<ExperimentConfig> = {}): ExperimentConfig {
  const ny = Math.max(8, Math.ceil(1.6 / h)); // at least 1.6 wide
  return {
    ...presetById('planar'),
    domain: { Lx: 51.2, Ly: ny * h },
    grid: { nx: Math.round(51.2 / h), ny },
    stimuli: [{ id: 'S1', shape: { type: 'rect', x0: 0, y0: 0, x1: 2, y1: ny * h }, amplitude: 1.2, start: 0, duration: 1 }],
    time: { maxDt, sampleInterval: 0.1, tEnd: 80 },
    probes: [{ id: 'A', x: 12.8, y: (ny * h) / 2 }, { id: 'B', x: 38.4, y: (ny * h) / 2 }],
    ...o,
  };
}

/** Diffusion-only forward Euler harness (reaction and stimulus disabled). */
export function diffuse(g: Grid, cond: Conductance, u0: Float64Array, dt: number, steps: number): Float64Array {
  const u = Float64Array.from(u0);
  const L = new Float64Array(g.n);
  for (let s = 0; s < steps; s++) {
    applyDiffusion(g, cond, u, L);
    for (let c = 0; c < g.n; c++) u[c] += dt * L[c];
  }
  return u;
}

export const sum = (x: ArrayLike<number>): number => Array.prototype.reduce.call(x, (s: any, y: any) => s + y, 0) as number;
export const maxAbsDiff = (a: ArrayLike<number>, b: ArrayLike<number>): number => {
  let m = 0;
  for (let i = 0; i < a.length; i++) m = Math.max(m, Math.abs(a[i] - b[i]));
  return m;
};
