/**
 * Draws a field with axes, colour bar and overlays into one 2D canvas. Pure
 * function of its inputs: the live viewport, the comparison view and PNG export
 * all call drawField(), so exported images match what is on screen.
 *
 * Colours are interpolated between cells for display only.
 */
import type { Grid } from '../simulation/grid.ts';
import type { ExperimentConfig, Lead, Probe, Shape } from '../simulation/types.ts';
import type { Singularity } from '../analysis/phase.ts';
import { contourSegments } from './contours.ts';
import { lut, css, type ColorMapName } from './colorMaps.ts';
import { INK, INK_2, LINE_2, MONO, PAGE, PROBE_COLORS, SANS } from './theme.ts';

export type FieldKind = 'u' | 'v' | 'activation' | 'coupling';

export interface Scale { lo: number; hi: number; map: ColorMapName; label: string }

export const FIELD_LABEL: Record<FieldKind, string> = {
  u: 'Excitation u',
  v: 'Recovery v',
  activation: 'First activation time',
  coupling: 'Coupling D',
};

const UNACTIVATED = 0xff2f2318; // ABGR of #18232F
const HOLE = 0xff33271c;

/** Colour-maps an array into an nx × ny bitmap with the y axis pointing up. */
export class FieldImage {
  readonly canvas = document.createElement('canvas');
  private readonly image: ImageData;
  private readonly px: Uint32Array;
  private readonly ctx: CanvasRenderingContext2D;
  readonly grid: Grid;

  constructor(grid: Grid) {
    this.grid = grid;
    this.canvas.width = grid.nx;
    this.canvas.height = grid.ny;
    this.ctx = this.canvas.getContext('2d')!;
    this.image = this.ctx.createImageData(grid.nx, grid.ny);
    this.px = new Uint32Array(this.image.data.buffer);
  }

  paint(data: ArrayLike<number>, mask: Uint8Array, s: Scale, tMax = Infinity): void {
    const table = new Uint32Array(lut(s.map).buffer);
    const f = 255 / (s.hi - s.lo || 1);
    const { nx, ny } = this.grid;
    for (let j = 0; j < ny; j++) {
      const row = (ny - 1 - j) * nx;
      for (let i = 0; i < nx; i++) {
        const c = j * nx + i;
        const x = data[c];
        this.px[row + i] = !mask[c] ? HOLE
          : x !== x || x > tMax ? UNACTIVATED
          : table[Math.max(0, Math.min(255, Math.round((x - s.lo) * f)))];
      }
    }
    this.ctx.putImageData(this.image, 0, 0);
  }
}

export interface Layout {
  x: number; y: number; w: number; h: number;
  /** CSS pixels per model length. */
  s: number;
  toPx(mx: number, my: number): [number, number];
  toModel(px: number, py: number): [number, number];
}

export function layoutFor(width: number, height: number, domain: { Lx: number; Ly: number }, compact = false): Layout {
  const m = compact ? { l: 30, r: 52, t: 8, b: 30 } : { l: 44, r: 66, t: 10, b: 40 };
  const s = Math.max(0.1, Math.min((width - m.l - m.r) / domain.Lx, (height - m.t - m.b) / domain.Ly));
  const w = domain.Lx * s;
  const h = domain.Ly * s;
  const x = Math.round(m.l + (width - m.l - m.r - w) / 2);
  const y = Math.round(m.t + (height - m.t - m.b - h) / 2);
  return {
    x, y, w, h, s,
    toPx: (mx, my) => [x + mx * s, y + h - my * s],
    toModel: (px, py) => [(px - x) / s, (y + h - py) / s],
  };
}

export interface Overlays {
  front: boolean;
  recovery: boolean;
  isochrones: boolean;
  probes: boolean;
  electrodes: boolean;
  stimuli: boolean;
  tips: boolean;
}

export interface FieldScene {
  config: ExperimentConfig;
  grid: Grid;
  mask: Uint8Array;
  field: FieldKind;
  scale: Scale;
  image: FieldImage;
  overlays: Overlays;
  u: ArrayLike<number>;
  v: ArrayLike<number>;
  first: ArrayLike<number>;
  probes: Probe[];
  lead: Lead;
  stimuli: { shape: Shape; active: boolean }[];
  tips: Singularity[];
  /** Actual extrema, reported beside the colour bar when outside the scale. */
  range?: { min: number; max: number };
  crosshair?: { x: number; y: number } | null;
  draft?: Shape | null;
  compact?: boolean;
}

export function niceStep(span: number, target: number): number {
  const raw = span / target;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const r = raw / mag;
  return (r < 1.5 ? 1 : r < 3.5 ? 2 : r < 7.5 ? 5 : 10) * mag;
}

const holeCache = new WeakMap<Uint8Array, Path2D>();
/** Non-conducting cells as merged row runs, in grid units with y down. */
function holePath(g: Grid, mask: Uint8Array): Path2D {
  let p = holeCache.get(mask);
  if (p) return p;
  p = new Path2D();
  for (let j = 0; j < g.ny; j++)
    for (let i = 0; i < g.nx; i++) {
      if (mask[j * g.nx + i]) continue;
      const i0 = i;
      while (i < g.nx && !mask[j * g.nx + i]) i++;
      p.rect(i0, g.ny - 1 - j, i - i0, 1);
    }
  holeCache.set(mask, p);
  return p;
}

const outlineCache = new WeakMap<Uint8Array, number[]>();
function holeOutline(g: Grid, mask: Uint8Array): number[] {
  let o = outlineCache.get(mask);
  if (!o) outlineCache.set(mask, (o = contourSegments(g, mask, 0.5)));
  return o;
}

function strokeSegments(ctx: CanvasRenderingContext2D, L: Layout, seg: number[]): void {
  ctx.beginPath();
  for (let q = 0; q < seg.length; q += 4) {
    ctx.moveTo(L.x + seg[q] * L.s, L.y + L.h - seg[q + 1] * L.s);
    ctx.lineTo(L.x + seg[q + 2] * L.s, L.y + L.h - seg[q + 3] * L.s);
  }
  ctx.stroke();
}

function shapePath(ctx: CanvasRenderingContext2D, L: Layout, s: Shape): void {
  ctx.beginPath();
  if (s.type === 'rect') {
    const [x, y] = L.toPx(s.x0, s.y1);
    ctx.rect(x, y, (s.x1 - s.x0) * L.s, (s.y1 - s.y0) * L.s);
  } else {
    const [x, y] = L.toPx(s.cx, s.cy);
    ctx.ellipse(x, y, s.rx * L.s, s.ry * L.s, 0, 0, 2 * Math.PI);
  }
}

/** Distinct marker shape per probe slot: circle, square, triangle, diamond. */
export function probeMarker(ctx: CanvasRenderingContext2D, slot: number, x: number, y: number, r: number): void {
  ctx.beginPath();
  if (slot === 0) ctx.arc(x, y, r, 0, 2 * Math.PI);
  else if (slot === 1) ctx.rect(x - r * 0.9, y - r * 0.9, r * 1.8, r * 1.8);
  else if (slot === 2) { ctx.moveTo(x, y - r * 1.15); ctx.lineTo(x + r * 1.1, y + r * 0.85); ctx.lineTo(x - r * 1.1, y + r * 0.85); ctx.closePath(); }
  else { ctx.moveTo(x, y - r * 1.25); ctx.lineTo(x + r * 1.25, y); ctx.lineTo(x, y + r * 1.25); ctx.lineTo(x - r * 1.25, y); ctx.closePath(); }
}

function tag(ctx: CanvasRenderingContext2D, text: string, x: number, y: number): void {
  ctx.font = `600 12px ${SANS}`;
  ctx.lineWidth = 4;
  ctx.strokeStyle = 'rgba(11,16,24,.85)';
  ctx.lineJoin = 'round';
  ctx.strokeText(text, x, y);
  ctx.fillStyle = INK;
  ctx.fillText(text, x, y);
}

const fmt = (x: number, step: number) => x.toFixed(Math.max(0, -Math.floor(Math.log10(step) + 1e-9)));

export function drawField(ctx: CanvasRenderingContext2D, width: number, height: number, sc: FieldScene): Layout {
  const { domain } = sc.config;
  const L = layoutFor(width, height, domain, sc.compact);
  const g = sc.grid;
  ctx.save();
  ctx.clearRect(0, 0, width, height);

  // Tissue
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.save();
  ctx.beginPath();
  ctx.rect(L.x, L.y, L.w, L.h);
  ctx.clip();
  ctx.drawImage(sc.image.canvas, L.x, L.y, L.w, L.h);

  // Non-conducting cells: flat fill, 45° hatch and outline, never a colour-map colour.
  ctx.save();
  ctx.translate(L.x, L.y);
  ctx.scale(L.w / g.nx, L.h / g.ny);
  const holes = holePath(g, sc.mask);
  ctx.fillStyle = '#1C2733';
  ctx.fill(holes);
  ctx.clip(holes);
  ctx.setTransform(ctx.getTransform().scale(g.nx / L.w, g.ny / L.h));
  ctx.strokeStyle = '#41546A';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let q = -L.h; q < L.w; q += 7) { ctx.moveTo(q, L.h); ctx.lineTo(q + L.h, 0); }
  ctx.stroke();
  ctx.restore();
  ctx.strokeStyle = '#8CA0B5';
  ctx.lineWidth = 1.25;
  strokeSegments(ctx, L, holeOutline(g, sc.mask));

  // Low-coupling regions are outlined because D is invisible in the other fields.
  if (sc.field !== 'coupling') {
    ctx.strokeStyle = 'rgba(237,243,248,.55)';
    ctx.setLineDash([2, 4]);
    for (const r of sc.config.regions) if (r.kind === 'coupling') { shapePath(ctx, L, r.shape); ctx.stroke(); }
    ctx.setLineDash([]);
  }

  if (sc.field === 'activation' && sc.overlays.isochrones && sc.scale.hi > sc.scale.lo) {
    const step = niceStep(sc.scale.hi - sc.scale.lo, 9);
    ctx.strokeStyle = 'rgba(11,16,24,.6)';
    ctx.lineWidth = 1;
    for (let t = step; t < sc.scale.hi; t += step) strokeSegments(ctx, L, contourSegments(g, sc.first, t, sc.mask));
  }
  if (sc.overlays.recovery) {
    ctx.strokeStyle = 'rgba(242,166,140,.9)';
    ctx.lineWidth = 1.25;
    strokeSegments(ctx, L, contourSegments(g, sc.v, 1, sc.mask));
  }
  if (sc.overlays.front) {
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.5;
    strokeSegments(ctx, L, contourSegments(g, sc.u, sc.config.analysis.threshold, sc.mask));
  }

  if (sc.overlays.stimuli) for (const s of sc.stimuli) {
    shapePath(ctx, L, s.shape);
    ctx.lineWidth = s.active ? 2 : 1;
    ctx.setLineDash(s.active ? [] : [5, 4]);
    ctx.strokeStyle = s.active ? '#FFFFFF' : 'rgba(237,243,248,.6)';
    ctx.stroke();
    ctx.setLineDash([]);
  }
  if (sc.draft) {
    shapePath(ctx, L, sc.draft);
    ctx.fillStyle = 'rgba(237,243,248,.18)';
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }
  ctx.restore();

  if (sc.overlays.tips) for (const p of sc.tips) {
    const [x, y] = L.toPx(p.x, p.y);
    for (const [w, c] of [[4, PAGE], [2, INK]] as const) {
      ctx.strokeStyle = c;
      ctx.lineWidth = w;
      ctx.beginPath();
      ctx.arc(x, y, 7, 0, 2 * Math.PI);
      ctx.moveTo(x - 3, y); ctx.lineTo(x + 3, y);
      if (p.charge > 0) { ctx.moveTo(x, y - 3); ctx.lineTo(x, y + 3); }
      ctx.stroke();
    }
  }
  if (sc.overlays.electrodes) {
    for (const [name, e] of [['−', sc.lead.a], ['+', sc.lead.b]] as const) {
      const [x, y] = L.toPx(e.x, e.y);
      ctx.beginPath();
      ctx.arc(x, y, 9, 0, 2 * Math.PI);
      ctx.fillStyle = 'rgba(11,16,24,.8)';
      ctx.fill();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.fillStyle = INK;
      ctx.font = `600 13px ${SANS}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(name, x, y + 0.5);
    }
  }
  if (sc.overlays.probes) for (const p of sc.probes) {
    const slot = 'ABCD'.indexOf(p.id);
    const [x, y] = L.toPx(p.x, p.y);
    probeMarker(ctx, slot, x, y, 6);
    ctx.lineJoin = 'round';
    ctx.strokeStyle = PAGE;
    ctx.lineWidth = 6;
    ctx.stroke();
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.fillStyle = PROBE_COLORS[slot];
    ctx.fill();
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    tag(ctx, p.id, x + 11, y - 7);
  }
  if (sc.crosshair) {
    const [x, y] = L.toPx(sc.crosshair.x, sc.crosshair.y);
    ctx.strokeStyle = 'rgba(237,243,248,.75)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (const [a, b] of [[4, 11], [-4, -11]]) { ctx.moveTo(x + a, y); ctx.lineTo(x + b, y); ctx.moveTo(x, y + a); ctx.lineTo(x, y + b); }
    ctx.stroke();
  }

  // Axes
  ctx.strokeStyle = LINE_2;
  ctx.lineWidth = 1;
  ctx.strokeRect(L.x - 0.5, L.y - 0.5, L.w + 1, L.h + 1);
  ctx.fillStyle = INK_2;
  ctx.font = `${sc.compact ? 10 : 11}px ${MONO}`;
  const step = niceStep(domain.Lx, sc.compact || L.w < 340 ? 4 : 6);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.beginPath();
  for (let t = 0; t <= domain.Lx + 1e-9; t += step) {
    const [x] = L.toPx(t, 0);
    ctx.moveTo(x, L.y + L.h + 1); ctx.lineTo(x, L.y + L.h + 5);
    ctx.fillText(fmt(t, step), x, L.y + L.h + 7);
  }
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  for (let t = 0; t <= domain.Ly + 1e-9; t += step) {
    const [, y] = L.toPx(0, t);
    ctx.moveTo(L.x - 1, y); ctx.lineTo(L.x - 5, y);
    if (t > 0) ctx.fillText(fmt(t, step), L.x - 8, y);
  }
  ctx.stroke();
  if (!sc.compact) {
    ctx.font = `11px ${SANS}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillText('x (model length)', L.x + L.w / 2, L.y + L.h + 22);
    ctx.save();
    ctx.translate(L.x - 32, L.y + L.h / 2);
    ctx.rotate(-Math.PI / 2);
    ctx.textBaseline = 'middle';
    ctx.fillText('y (model length)', 0, 0);
    ctx.restore();
  }

  // Colour bar
  const bx = L.x + L.w + 12;
  const bw = 10;
  const { lo, hi, map } = sc.scale;
  const grad = ctx.createLinearGradient(0, L.y + L.h, 0, L.y);
  for (let q = 0; q <= 32; q++) grad.addColorStop(q / 32, css(map, q / 32));
  ctx.fillStyle = grad;
  ctx.fillRect(bx, L.y, bw, L.h);
  ctx.strokeStyle = LINE_2;
  ctx.strokeRect(bx - 0.5, L.y - 0.5, bw + 1, L.h + 1);
  ctx.font = `${sc.compact ? 10 : 11}px ${MONO}`;
  ctx.fillStyle = INK_2;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  const cs = niceStep(hi - lo, 5);
  for (let t = Math.ceil(lo / cs - 1e-9) * cs; t <= hi + 1e-9; t += cs) {
    const y = L.y + L.h * (1 - (t - lo) / (hi - lo));
    ctx.fillText(fmt(t, cs), bx + bw + 5, Math.min(L.y + L.h - 5, Math.max(L.y + 5, y)));
  }
  if (sc.range && sc.range.max > hi * 1.02) {
    ctx.fillStyle = '#F2B84B';
    ctx.fillText(`▲${sc.range.max.toFixed(2)}`, bx - 1, L.y + 22);
  }
  ctx.restore();
  return L;
}

/** Fixed scales for u and v so that runs are comparable; data-driven only for times and D. */
export function scaleFor(kind: FieldKind, uMap: ColorMapName, o: { tMax: number; Dmax: number }): Scale {
  switch (kind) {
    case 'u': return { lo: 0, hi: 1, map: uMap, label: 'u (normalized)' };
    case 'v': return { lo: 0, hi: 2.2, map: 'rocket', label: 'v (dimensionless)' };
    case 'activation': return { lo: 0, hi: Math.max(1, o.tMax), map: 'viridis', label: 't (model time)' };
    case 'coupling': return { lo: 0, hi: Math.max(0.1, o.Dmax), map: 'cividis', label: 'D (length²/time)' };
  }
}
