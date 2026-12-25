/** Timestep policy and the single explicit Euler update shared by all solvers. */
import type { ModelParams } from './types.ts';
import { reactionU, reactionV } from './reaction.ts';

/** Engineering margin applied to the sufficient diffusion bound 1 / maxRow. */
export const DIFFUSION_SAFETY = 0.8;

/**
 * Upper timestep limit for the local kinetics. Established empirically by
 * tests/numerical/stability.test.ts over the parameter ranges that validate()
 * accepts; it is a stability cap, not an accuracy statement.
 */
export const REACTION_DT_CAP = 0.02;

export interface TimestepPolicy {
  dt: number;
  /** Steps per sampling interval; dt * stepsPerSample = sampleInterval. */
  stepsPerSample: number;
  /** 0.8 / maxRow, Infinity without diffusion. */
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
  // Round down so that samples fall exactly on integer steps.
  const stepsPerSample = Math.max(1, Math.ceil(sampleInterval / bound - 1e-9));
  return {
    dt: sampleInterval / stepsPerSample,
    stepsPerSample, diffusionLimit, reactionLimit: REACTION_DT_CAP, requested: maxDt, limitedBy,
  };
}

/** States outside these limits stop the run; nothing is ever clamped. */
export interface StateLimits { uMin: number; uMax: number; vMin: number; vMax: number }

export function stateLimits(p: ModelParams): StateLimits {
  // u must stay away from the pole of the recovery equation at u = -mu2.
  return { uMin: -0.9 * p.mu2, uMax: 5, vMin: -5, vMax: 25 };
}

/**
 * One forward Euler step for every cell, reading only the old level:
 *   u' = u + dt (rhs + F(u, v)),  v' = v + dt G(u, v)
 * where rhs already holds L(u) + I_stim. Non-tissue cells have u = v = rhs = 0
 * and F = G = 0 there, so they stay exactly zero without a branch.
 *
 * The first upward threshold crossing of each cell is recorded by linear
 * interpolation inside the bracketing step; later ones are counted. Returns -1, or the first cell whose
 * new state is outside `lim` (NaN fails the comparison too).
 */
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
