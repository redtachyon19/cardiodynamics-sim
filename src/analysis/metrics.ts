/** Run-level metrics. Unavailable quantities are null, never zero. */

/**
 * Signed conduction velocity along x between two probes with (nearly) equal y.
 * Meaningful only for a front travelling along x.
 */
export function planarVelocity(
  a: { x: number; y: number; t: number | null },
  b: { x: number; y: number; t: number | null },
  opts: { minDt: number; maxDy: number },
): { value: number | null; reason?: string } {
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
