/** Single-cell solver: the tissue equations with diffusion disabled. */
import type { ModelParams } from './types.ts';
import { reactionU, reactionV } from './reaction.ts';
import { stimulusAmplitude } from './stimuli.ts';

export interface CellPulse { start: number; duration: number; amplitude: number }

export interface CellTrace {
  t: Float64Array;
  u: Float64Array;
  v: Float64Array;
  /** Mean stimulus over the step that starts at each sample. */
  stim: Float64Array;
}

const POINT = { type: 'rect', x0: 0, y0: 0, x1: 1, y1: 1 } as const;

export function runCell(
  p: ModelParams, pulses: CellPulse[], opts: { dt: number; tEnd: number; sampleEvery: number },
): CellTrace {
  const { dt, sampleEvery } = opts;
  const steps = Math.round(opts.tEnd / dt);
  const n = Math.floor(steps / sampleEvery) + 1;
  const out: CellTrace = {
    t: new Float64Array(n), u: new Float64Array(n), v: new Float64Array(n), stim: new Float64Array(n),
  };
  const specs = pulses.map((q, i) => ({ id: `S${i + 1}`, shape: POINT, ...q }));
  let u = 0;
  let v = 0;
  for (let s = 0; s <= steps; s++) {
    const t = s * dt;
    let I = 0;
    for (const q of specs) I += stimulusAmplitude(q, t, dt);
    if (s % sampleEvery === 0) {
      const r = s / sampleEvery;
      out.t[r] = t; out.u[r] = u; out.v[r] = v; out.stim[r] = I;
    }
    const du = reactionU(u, v, p.k, p.a) + I;
    const dv = reactionV(u, v, p.k, p.a, p.epsilon0, p.mu1, p.mu2);
    u += dt * du;
    v += dt * dv;
    if (!Number.isFinite(u) || !Number.isFinite(v)) throw new RangeError(`Single-cell run diverged at t = ${t}.`);
  }
  return out;
}
