import type { ModelParams } from './types.ts';

export function reactionU(u: number, v: number, k: number, a: number): number {
  return -k * u * (u - a) * (u - 1) - u * v;
}

export function reactionV(
  u: number, v: number, k: number, a: number, epsilon0: number, mu1: number, mu2: number,
): number {
  return -(epsilon0 + (mu1 * v) / (u + mu2)) * (v + k * u * (u - a - 1));
}

export function nullclineU(u: number, p: ModelParams): number {
  return -p.k * (u - p.a) * (u - 1);
}

export function nullclineV(u: number, p: ModelParams): number {
  return -p.k * u * (u - p.a - 1);
}
