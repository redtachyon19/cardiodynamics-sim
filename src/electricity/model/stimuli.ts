import type { Stimulus } from './types.ts';
import { cellsInShape, type Grid, type Tissue } from './grid.ts';

export interface CompiledStimulus {
  spec: Stimulus;
  cells: Int32Array;
}

export function compileStimulus(g: Grid, tissue: Tissue, spec: Stimulus): CompiledStimulus {
  return { spec, cells: Int32Array.from(cellsInShape(g, spec.shape).filter((c) => tissue.mask[c] === 1)) };
}

export function stimulusAmplitude(s: Stimulus, t: number, dt: number): number {
  const count = s.count ?? 1;
  const period = s.period ?? Infinity;
  let overlap = 0;
  const first = Number.isFinite(period) ? Math.max(0, Math.floor((t - s.start) / period)) : 0;
  for (let p = first; p <= first + 1 && p < count; p++) {
    const on = s.start + (p === 0 ? 0 : p * period);
    overlap += Math.max(0, Math.min(t + dt, on + s.duration) - Math.max(t, on));
  }
  return overlap > dt * 1e-9 ? (s.amplitude * overlap) / dt : 0;
}

export function pulseOnsets(s: Stimulus, tMax: number): number[] {
  const out: number[] = [];
  for (let p = 0; p < (s.count ?? 1); p++) {
    const t = s.start + p * (s.period ?? 0);
    if (t > tMax) break;
    out.push(t);
  }
  return out;
}
