/**
 * Local reaction terms of the Aliev–Panfilov model. This is the only place in
 * the TypeScript code where the equations are written down; the tissue engine
 * and the single-cell solver both call these two functions.
 *
 *   F(u,v) = -k u (u - a)(u - 1) - u v
 *   G(u,v) = -(epsilon0 + mu1 v / (u + mu2)) (v + k u (u - a - 1))
 */
import type { ModelParams } from './types.ts';

export function reactionU(u: number, v: number, k: number, a: number): number {
  return -k * u * (u - a) * (u - 1) - u * v;
}

export function reactionV(
  u: number, v: number, k: number, a: number, epsilon0: number, mu1: number, mu2: number,
): number {
  return -(epsilon0 + (mu1 * v) / (u + mu2)) * (v + k * u * (u - a - 1));
}

/** Non-trivial branch of du/dt = 0 (the other branch is u = 0). */
export function nullclineU(u: number, p: ModelParams): number {
  return -p.k * (u - p.a) * (u - 1);
}

/** Branch of dv/dt = 0 with v >= 0 for 0 <= u <= 1 + a. */
export function nullclineV(u: number, p: ModelParams): number {
  return -p.k * u * (u - p.a - 1);
}
