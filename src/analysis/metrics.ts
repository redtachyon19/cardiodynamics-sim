/** Run-level metrics. Unavailable quantities are null, never zero. */
import type { Grid } from '../simulation/grid.ts';

/** True if every cell on the straight line from a to b has the same positive coupling. */
export function uniformBetween(
  g: Grid, D: ArrayLike<number>, a: { x: number; y: number }, b: { x: number; y: number },
): boolean {
  const n = Math.max(1, Math.ceil((2 * Math.hypot(b.x - a.x, b.y - a.y)) / g.h));
  const at = (q: number) => {
    const i = Math.min(g.nx - 1, Math.floor((a.x + ((b.x - a.x) * q) / n) / g.h));
    const j = Math.min(g.ny - 1, Math.floor((a.y + ((b.y - a.y) * q) / n) / g.h));
    return D[j * g.nx + i];
  };
  const d0 = at(0);
  for (let q = 0; q <= n; q++) if (at(q) !== d0 || d0 <= 0) return false;
  return true;
}

/**
 * Signed conduction velocity along x between two probes with (nearly) equal y.
 * Pass the sampled cell centres, not the requested probe coordinates: these differ
 * by up to h/2 each, which would bias the speed. Meaningful only for a front travelling along x.
 */
export function planarVelocity(
  a: { x: number; y: number; t: number | null },
  b: { x: number; y: number; t: number | null },
  opts: { minDt: number; maxDy: number; uniform: boolean },
): { value: number | null; reason?: string } {
  // Across an obstacle or a coupling change the front is not planar and its path is unknown.
  if (!opts.uniform) return { value: null, reason: 'tissue between the probes is not uniform' };
  if (a.t === null || b.t === null) return { value: null, reason: 'waiting for both probes to activate' };
  if (Math.abs(a.y - b.y) > opts.maxDy) return { value: null, reason: 'probes are not aligned along x' };
  if (Math.abs(b.x - a.x) < 1e-9) return { value: null, reason: 'probes share the same x' };
  const dt = b.t - a.t;
  if (Math.abs(dt) < opts.minDt) return { value: null, reason: 'activation times too close to resolve' };
  return { value: (b.x - a.x) / dt };
}

/** Fraction of tissue cells with u >= threshold at one instant. */
export function excitedFraction(u: ArrayLike<number>, mask: Uint8Array, activeCount: number, threshold: number): number {
  let n = 0;
  for (let c = 0; c < u.length; c++) if (mask[c] && u[c] >= threshold) n++;
  return n / activeCount;
}

/** Fraction of tissue cells activated at least once. */
export function activatedFraction(count: ArrayLike<number>, activeCount: number): number {
  let n = 0;
  for (let c = 0; c < count.length; c++) if (count[c] > 0) n++;
  return n / activeCount;
}
