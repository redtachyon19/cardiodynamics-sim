import type { Grid, Tissue } from './grid.ts';

export function faceD(Di: number, Dj: number): number {
  return Di > 0 && Dj > 0 ? (2 * Di * Dj) / (Di + Dj) : 0;
}

export interface Conductance {
  east: Float64Array;
  north: Float64Array;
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

export function applyDiffusion(g: Grid, cond: Conductance, u: Float64Array, out: Float64Array): void {
  const { nx, ny } = g;
  const { east, north } = cond;
  for (let j = 0; j < ny; j++) {
    const row = j * nx;
    const last = row + nx - 1;
    const south = j > 0 ? nx : 0;
    const up = j < ny - 1 ? nx : 0;
    let fluxW = 0;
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
