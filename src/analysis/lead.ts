/**
 * Virtual lead: a simplified projection of the discrete source L(u) = div(D grad u)
 * onto two point electrodes above the sheet, in arbitrary units.
 *
 *   w_e = 1 / sqrt((x - x_e)² + (y - y_e)² + z_e²),   w = w_B - w_A
 *   S   = h² Σ_i w_i L(u)_i
 *
 * Omitted: conductivity and geometric constants, torso, bath, return path.
 */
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

/** S from an already evaluated L(u) of the same state. */
export function leadSignal(g: Grid, w: Float64Array, Lu: Float64Array): number {
  let s = 0;
  for (let c = 0; c < g.n; c++) s += w[c] * Lu[c];
  return s * g.h * g.h;
}

/** Equivalent symmetric edge form -h² Σ_faces g_f (w_j - w_i)(u_j - u_i); used for verification. */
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
