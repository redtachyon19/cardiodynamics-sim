import type { ModelParams } from './types.ts';
import { reactionU, reactionV } from './reaction.ts';

export const DIFFUSION_SAFETY = 0.8;

export const REACTION_DT_CAP = 0.02;

export interface TimestepPolicy {
  dt: number;
  stepsPerSample: number;
  diffusionLimit: number;
  reactionLimit: number;
  requested: number;
  limitedBy: 'requested' | 'diffusion' | 'reaction';
}

export function chooseTimestep(maxDt: number, maxRow: number, sampleInterval: number): TimestepPolicy {
  const diffusionLimit = maxRow > 0 ? DIFFUSION_SAFETY / maxRow : Infinity;
  const bound = Math.min(maxDt, diffusionLimit, REACTION_DT_CAP);
  const limitedBy =
    bound === maxDt ? 'requested' : bound === diffusionLimit ? 'diffusion' : 'reaction';
  const stepsPerSample = Math.max(1, Math.ceil(sampleInterval / bound - 1e-9));
  return {
    dt: sampleInterval / stepsPerSample,
    stepsPerSample, diffusionLimit, reactionLimit: REACTION_DT_CAP, requested: maxDt, limitedBy,
  };
}

export interface StateLimits { uMin: number; uMax: number; vMin: number; vMax: number }

export function stateLimits(p: ModelParams): StateLimits {
  return { uMin: -0.9 * p.mu2, uMax: 5, vMin: -5, vMax: 25 };
}

export function eulerStep(
  u: Float64Array, v: Float64Array, uNext: Float64Array, vNext: Float64Array, rhs: Float64Array,
  p: ModelParams, dt: number, t: number, threshold: number, lim: StateLimits,
  first: Float64Array, count: Uint16Array,
): number {
  const { k, a, epsilon0, mu1, mu2 } = p;
  const { uMin, uMax, vMin, vMax } = lim;
  let bad = -1;
  for (let c = 0; c < u.length; c++) {
    const uc = u[c];
    const vc = v[c];
    const un = uc + dt * (rhs[c] + reactionU(uc, vc, k, a));
    const vn = vc + dt * reactionV(uc, vc, k, a, epsilon0, mu1, mu2);
    uNext[c] = un;
    vNext[c] = vn;
    if (un >= threshold && uc < threshold) {
      if (count[c] === 0) first[c] = t + (dt * (threshold - uc)) / (un - uc);
      count[c]++;
    }
    if (!(un > uMin && un < uMax && vn > vMin && vn < vMax) && bad < 0) bad = c;
  }
  return bad;
}
