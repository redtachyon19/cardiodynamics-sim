import type { Lead } from '../simulation/types.ts';
import { cellX, cellY, type Grid } from '../simulation/grid.ts';
import type { Conductance } from '../simulation/diffusion.ts';

export function leadWeights(g: Grid, mask: Uint8Array, lead: Lead): Float64Array {
  const w = new Float64Array(g.n);
  const inv = (e: Lead['a'], x: number, y: number) =>
    1 / Math.sqrt((x - e.x) ** 2 + (y - e.y) ** 2 + e.z ** 2);
  for (let j = 0; j < g.ny; j++)
    for (let i = 0; i < g.nx; i++) {
      const c = j * g.nx + i;
      if (mask[c]) w[c] = inv(lead.b, cellX(g, i), cellY(g, j)) - inv(lead.a, cellX(g, i), cellY(g, j));
    }
  return w;
}

export function leadSignal(g: Grid, w: Float64Array, Lu: Float64Array): number {
  let s = 0;
  for (let c = 0; c < g.n; c++) s += w[c] * Lu[c];
  return s * g.h * g.h;
}

export function leadSignalEdgeForm(g: Grid, cond: Conductance, w: Float64Array, u: Float64Array): number {
  let s = 0;
  for (let j = 0; j < g.ny; j++)
    for (let i = 0; i < g.nx; i++) {
      const c = j * g.nx + i;
      if (i < g.nx - 1) s += cond.east[c] * (w[c + 1] - w[c]) * (u[c + 1] - u[c]);
      if (j < g.ny - 1) s += cond.north[c] * (w[c + g.nx] - w[c]) * (u[c + g.nx] - u[c]);
    }
  return -s * g.h * g.h;
}
