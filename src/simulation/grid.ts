/**
 * Uniform cell-centred Cartesian grid.
 *
 * Orientation: index = j * nx + i, x_i = (i + 1/2) h to the right and
 * y_j = (j + 1/2) h upwards, with the origin at the lower-left tissue corner.
 * Renderers flip rows for display; nothing else does.
 */
import type { ExperimentConfig, Shape, Texture } from './types.ts';
import { mulberry32 } from './rng.ts';

export interface Grid {
  nx: number;
  ny: number;
  h: number;
  n: number;
}

export interface Tissue {
  /** 1 = tissue, 0 = non-conducting. */
  mask: Uint8Array;
  /** Cell-centred coupling; 0 in non-tissue cells. */
  D: Float64Array;
  /** Number of tissue cells. */
  activeCount: number;
}

export function makeGrid(config: Pick<ExperimentConfig, 'domain' | 'grid'>): Grid {
  const { nx, ny } = config.grid;
  return { nx, ny, h: config.domain.Lx / nx, n: nx * ny };
}

export const cellIndex = (g: Grid, i: number, j: number): number => j * g.nx + i;
export const cellX = (g: Grid, i: number): number => (i + 0.5) * g.h;
export const cellY = (g: Grid, j: number): number => (j + 0.5) * g.h;

/** Index of the cell containing (x, y), or -1 outside the domain. */
export function locate(g: Grid, x: number, y: number): number {
  const i = Math.floor(x / g.h);
  const j = Math.floor(y / g.h);
  if (!(i >= 0 && j >= 0 && i < g.nx && j < g.ny)) return -1;
  return j * g.nx + i;
}

/** Centre of the cell containing (x, y): the position at which a probe really samples. */
export function sampledPosition(g: Grid, x: number, y: number): { x: number; y: number } {
  const c = locate(g, x, y);
  return { x: cellX(g, c % g.nx), y: cellY(g, Math.floor(c / g.nx)) };
}

export function shapeContains(s: Shape, x: number, y: number): boolean {
  if (s.type === 'rect') return x >= s.x0 && x < s.x1 && y >= s.y0 && y < s.y1;
  const dx = (x - s.cx) / s.rx;
  const dy = (y - s.cy) / s.ry;
  return dx * dx + dy * dy <= 1;
}

export function shapeBounds(s: Shape): { x0: number; y0: number; x1: number; y1: number } {
  if (s.type === 'rect') return s;
  return { x0: s.cx - s.rx, y0: s.cy - s.ry, x1: s.cx + s.rx, y1: s.cy + s.ry };
}

/** Indices of all grid cells whose centre lies in the shape. */
export function cellsInShape(g: Grid, s: Shape): number[] {
  const b = shapeBounds(s);
  const i0 = Math.max(0, Math.floor(b.x0 / g.h) - 1);
  const i1 = Math.min(g.nx - 1, Math.ceil(b.x1 / g.h) + 1);
  const j0 = Math.max(0, Math.floor(b.y0 / g.h) - 1);
  const j1 = Math.min(g.ny - 1, Math.ceil(b.y1 / g.h) + 1);
  const out: number[] = [];
  for (let j = j0; j <= j1; j++)
    for (let i = i0; i <= i1; i++)
      if (shapeContains(s, cellX(g, i), cellY(g, j))) out.push(j * g.nx + i);
  return out;
}

/**
 * Disc centres of a seeded texture. They are drawn in model coordinates, so the
 * same seed produces the same geometry at every grid resolution. The number of
 * discs follows from Poisson-disc coverage: covered fraction = 1 - exp(-n A_disc / A).
 */
export function textureDiscs(t: Texture): { cx: number; cy: number }[] {
  const b = shapeBounds(t.within);
  const area = (b.x1 - b.x0) * (b.y1 - b.y0);
  const count = Math.round((-Math.log(1 - t.coverage) * area) / (Math.PI * t.radius * t.radius));
  const rand = mulberry32(t.seed);
  return Array.from({ length: count }, () => ({
    cx: b.x0 + rand() * (b.x1 - b.x0),
    cy: b.y0 + rand() * (b.y1 - b.y0),
  }));
}

export function buildTissue(config: ExperimentConfig, g: Grid): Tissue {
  const mask = new Uint8Array(g.n).fill(1);
  const D = new Float64Array(g.n).fill(config.D);
  const paint = (cells: Iterable<number>, kind: 'insulator' | 'coupling', value = 0) => {
    for (const c of cells) {
      mask[c] = kind === 'insulator' ? 0 : 1;
      D[c] = kind === 'insulator' ? 0 : value;
    }
  };
  const t = config.texture;
  if (t) {
    for (const { cx, cy } of textureDiscs(t)) {
      const cells = cellsInShape(g, { type: 'ellipse', cx, cy, rx: t.radius, ry: t.radius });
      paint(
        cells.filter((c) => shapeContains(t.within, cellX(g, c % g.nx), cellY(g, Math.floor(c / g.nx)))),
        t.kind, t.D,
      );
    }
  }
  for (const r of config.regions) paint(cellsInShape(g, r.shape), r.kind, r.D);
  let activeCount = 0;
  for (let c = 0; c < g.n; c++) activeCount += mask[c];
  return { mask, D, activeCount };
}
