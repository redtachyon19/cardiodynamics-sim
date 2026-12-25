/**
 * Phase singularities of a snapshot.
 *
 * Phase:      phi = atan2((v - v*) / vScale, u - u*), centre (u*, v*) below.
 * Detection:  the four corner differences around each 2 x 2 block of tissue cells
 *             are wrapped to (-pi, pi]; their sum is 2 pi times the winding number.
 * Clustering: same-sign hits closer than `mergeRadius` are averaged.
 *
 * Failure cases: blocks touching insulators or the domain edge are skipped, so
 * a wave circulating around an obstacle has no singularity in the tissue; the
 * result depends on the chosen centre; a singular point appears transiently
 * wherever a front meets a refractory tail. One marker is therefore not
 * evidence of sustained reentry.
 */
import type { Grid } from '../simulation/grid.ts';

export const PHASE_CENTRE = { u: 0.5, v: 1.0, vScale: 2.0 } as const;

export interface Singularity { x: number; y: number; charge: 1 | -1 }

export function wrapPhase(d: number): number {
  return d - 2 * Math.PI * Math.ceil((d - Math.PI) / (2 * Math.PI));
}

export function findSingularities(
  g: Grid, mask: Uint8Array, u: ArrayLike<number>, v: ArrayLike<number>, mergeRadius = 2,
): Singularity[] {
  const phase = (c: number) => Math.atan2((v[c] - PHASE_CENTRE.v) / PHASE_CENTRE.vScale, u[c] - PHASE_CENTRE.u);
  const clusters: { x: number; y: number; n: number; charge: 1 | -1 }[] = [];
  for (let j = 0; j < g.ny - 1; j++) {
    for (let i = 0; i < g.nx - 1; i++) {
      const c0 = j * g.nx + i;
      const c1 = c0 + 1;
      const c2 = c1 + g.nx;
      const c3 = c0 + g.nx;
      // Quick reject: a loop around the centre must straddle u*.
      const s = +(u[c0] > PHASE_CENTRE.u) + +(u[c1] > PHASE_CENTRE.u) + +(u[c2] > PHASE_CENTRE.u) + +(u[c3] > PHASE_CENTRE.u);
      if (s === 0 || s === 4 || !(mask[c0] && mask[c1] && mask[c2] && mask[c3])) continue;
      const p = [phase(c0), phase(c1), phase(c2), phase(c3)];
      const w = Math.round(
        (wrapPhase(p[1] - p[0]) + wrapPhase(p[2] - p[1]) + wrapPhase(p[3] - p[2]) + wrapPhase(p[0] - p[3])) / (2 * Math.PI),
      );
      if (w === 0) continue;
      const charge = w > 0 ? 1 : -1;
      const x = (i + 1) * g.h;
      const y = (j + 1) * g.h;
      const near = clusters.find((k) => k.charge === charge && Math.hypot(k.x - x, k.y - y) < mergeRadius);
      if (near) {
        near.x += (x - near.x) / (near.n + 1);
        near.y += (y - near.y) / (near.n + 1);
        near.n++;
      } else clusters.push({ x, y, n: 1, charge });
    }
  }
  return clusters.map(({ x, y, charge }) => ({ x, y, charge }));
}
