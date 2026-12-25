/**
 * Conservative nearest-neighbour discretization of div(D grad u).
 *
 *   L(u)_i = (1/h²) Σ_j faceD(D_i, D_j) (u_j - u_i)
 *
 * Each face owns one coefficient, so the flux leaving one cell is exactly the
 * flux entering its neighbour. Faces on the domain edge or next to a
 * non-conducting cell have zero conductance, which is the no-flux condition.
 */
import type { Grid, Tissue } from './grid.ts';

/** Harmonic mean of two positive couplings, 0 if either vanishes. */
export function faceD(Di: number, Dj: number): number {
  return Di > 0 && Dj > 0 ? (2 * Di * Dj) / (Di + Dj) : 0;
}

export interface Conductance {
  /** Face between (i, j) and (i+1, j), already divided by h². */
  east: Float64Array;
  /** Face between (i, j) and (i, j+1), already divided by h². */
  north: Float64Array;
  /** max_i Σ faceD / h², which sets the explicit diffusion limit 1 / maxRow. */
  maxRow: number;
}

export function buildConductance(g: Grid, tissue: Tissue): Conductance {
  const { nx, ny, h, n } = g;
  const { mask, D } = tissue;
  const east = new Float64Array(n);
  const north = new Float64Array(n);
  const h2 = h * h;
  for (let j = 0; j < ny; j++) {
    for (let i = 0; i < nx; i++) {
      const c = j * nx + i;
      if (!mask[c]) continue;
      if (i < nx - 1 && mask[c + 1]) east[c] = faceD(D[c], D[c + 1]) / h2;
      if (j < ny - 1 && mask[c + nx]) north[c] = faceD(D[c], D[c + nx]) / h2;
    }
  }
  let maxRow = 0;
  for (let j = 0; j < ny; j++) {
    for (let i = 0; i < nx; i++) {
      const c = j * nx + i;
      const s = east[c] + north[c] + (i > 0 ? east[c - 1] : 0) + (j > 0 ? north[c - nx] : 0);
      if (s > maxRow) maxRow = s;
    }
  }
  return { east, north, maxRow };
}

/** out = L(u). `out` must not alias `u`. */
export function applyDiffusion(g: Grid, cond: Conductance, u: Float64Array, out: Float64Array): void {
  const { nx, ny } = g;
  const { east, north } = cond;
  for (let j = 0; j < ny; j++) {
    const row = j * nx;
    const last = row + nx - 1;
    const south = j > 0 ? nx : 0; // offset 0 gives u[c] - u[c] = 0 on the edge row
    const up = j < ny - 1 ? nx : 0;
    let fluxW = 0; // flux through the western face, directed east
    for (let c = row; c < last; c++) {
      const uc = u[c];
      const fluxE = east[c] * (u[c + 1] - uc);
      out[c] = fluxE - fluxW + north[c] * (u[c + up] - uc) - north[c - south] * (uc - u[c - south]);
      fluxW = fluxE;
    }
    const uc = u[last];
    out[last] = -fluxW + north[last] * (u[last + up] - uc) - north[last - south] * (uc - u[last - south]);
  }
}
