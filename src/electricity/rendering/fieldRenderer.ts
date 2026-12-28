import type { Grid } from '../model/grid.ts';
import type { ExperimentConfig, Lead, Probe, Shape } from '../model/types.ts';
import type { Singularity } from '../analysis/phase.ts';
import { contourSegments } from './contours.ts';
import { lut, css, type ColorMapName } from '../../shared/colorMaps.ts';
import { dimension, hatch } from '../../shared/draw.ts';
import { INK, INK_2, LINE_2, PAGE, PANEL, SANS, WARN } from '../../shared/theme.ts';

export type FieldKind = 'u' | 'v' | 'activation' | 'coupling';

export interface Scale { lo: number; hi: number; map: ColorMapName; label: string }

export const FIELD_LABEL: Record<FieldKind, string> = {
  u: 'Excitation u',
  v: 'Recovery v',
  activation: 'First activation time',
  coupling: 'Coupling D',
};

const UNACTIVATED = 0xff22242a;
const HOLE = 0xff131417;

const tint = (p: number, a: number): number => {
  const mix = (shift: number, to: number) => { const q = (p >> shift) & 255; return Math.round(q + a * (to - q)) << shift; };
  return (0xff000000 | mix(16, 0x62) | mix(8, 0x50) | mix(0, 0x23)) >>> 0;
};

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

  paint(data: ArrayLike<number>, mask: Uint8Array, s: Scale, tMax = Infinity, recovery?: ArrayLike<number>): void {
    const table = new Uint32Array(lut(s.map).buffer);
    const f = 255 / (s.hi - s.lo || 1);
    const { nx, ny } = this.grid;
    for (let j = 0; j < ny; j++) {
      const row = (ny - 1 - j) * nx;
      for (let i = 0; i < nx; i++) {
        const c = j * nx + i;
        const x = data[c];
        const p = !mask[c] ? HOLE
          : x !== x || x > tMax ? UNACTIVATED
          : table[Math.max(0, Math.min(255, Math.round((x - s.lo) * f)))];
        this.px[row + i] = recovery && mask[c] && x < 0.25 && recovery[c] > 0 ? tint(p, Math.min(1, recovery[c] / 1.6) * Math.min(1, 1 - 4 * x)) : p;
      }
    }
    this.ctx.putImageData(this.image, 0, 0);
  }
}

export interface Layout {
  x: number; y: number; w: number; h: number;
  s: number;
  toPx(mx: number, my: number): [number, number];
  toModel(px: number, py: number): [number, number];
}

export function layoutFor(width: number, height: number, domain: { Lx: number; Ly: number }, compact = false): Layout {
  const m = compact ? { l: 30, r: 52, t: 8, b: 30 } : { l: 26, r: 48, t: 40, b: 26 };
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
  earlier: boolean;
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
  tipPath?: { x: number; y: number }[];
  earlier?: ArrayLike<number>[];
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

export function probeMarker(ctx: CanvasRenderingContext2D, slot: number, x: number, y: number, r: number): void {
  ctx.beginPath();
  if (slot === 0) ctx.arc(x, y, r, 0, 2 * Math.PI);
  else if (slot === 1) ctx.rect(x - r * 0.9, y - r * 0.9, r * 1.8, r * 1.8);
  else if (slot === 2) { ctx.moveTo(x, y - r * 1.15); ctx.lineTo(x + r * 1.1, y + r * 0.85); ctx.lineTo(x - r * 1.1, y + r * 0.85); ctx.closePath(); }
  else { ctx.moveTo(x, y - r * 1.25); ctx.lineTo(x + r * 1.25, y); ctx.lineTo(x, y + r * 1.25); ctx.lineTo(x - r * 1.25, y); ctx.closePath(); }
}

function tag(ctx: CanvasRenderingContext2D, text: string, x: number, y: number): void {
  ctx.font = `600 15px ${SANS}`;
  ctx.lineWidth = 4;
  ctx.strokeStyle = 'rgba(15,13,13,.85)';
  ctx.lineJoin = 'round';
  ctx.strokeText(text, x, y);
  ctx.fillStyle = INK;
  ctx.fillText(text, x, y);
}

const TIP = '#C4E6F3';

const pathCache = new WeakMap<object, Path2D>();
function earlierPath(g: Grid, u: ArrayLike<number>, level: number, mask: Uint8Array): Path2D {
  let p = pathCache.get(u as object);
  if (p) return p;
  p = new Path2D(chain(contourSegments(g, u, level, mask)));
  pathCache.set(u as object, p);
  return p;
}

function chain(seg: number[]): string {
  const key = (q: number) => `${seg[q].toFixed(4)},${seg[q + 1].toFixed(4)}`;
  const ends = new Map<string, number[]>();
  for (let q = 0; q < seg.length; q += 2) { const k = key(q); ends.set(k, [...(ends.get(k) ?? []), q]); }
  const used = new Uint8Array(seg.length / 4);
  const follow = (from: number) => {
    let out = '', q = from;
    while (true) {
      const next = ends.get(key(q))!.find((r) => !used[r >> 2]);
      if (next === undefined) return out;
      used[next >> 2] = 1;
      q = next ^ 2;
      out += `L${key(q)}`;
    }
  };
  let d = '';
  const starts = [...ends.values()].filter((v) => v.length === 1).map((v) => v[0]);
  for (const q of [...starts, ...Array.from(used, (_, i) => 4 * i)]) if (!used[q >> 2]) d += `M${key(q)}${follow(q)}`;
  return d;
}

const fmt = (x: number, step: number) => x.toFixed(Math.max(0, -Math.floor(Math.log10(step) + 1e-9)));

export function drawField(ctx: CanvasRenderingContext2D, width: number, height: number, sc: FieldScene): Layout {
  const { domain } = sc.config;
  const L = layoutFor(width, height, domain, sc.compact);
  const g = sc.grid;
  ctx.save();
  ctx.clearRect(0, 0, width, height);

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.save();
  ctx.beginPath();
  ctx.rect(L.x, L.y, L.w, L.h);
  ctx.clip();
  ctx.drawImage(sc.image.canvas, L.x, L.y, L.w, L.h);

  ctx.save();
  ctx.translate(L.x, L.y);
  ctx.scale(L.w / g.nx, L.h / g.ny);
  const holes = holePath(g, sc.mask);
  ctx.fillStyle = PANEL;
  ctx.fill(holes);
  ctx.clip(holes);
  ctx.setTransform(ctx.getTransform().scale(g.nx / L.w, g.ny / L.h));
  hatch(ctx, 0, 0, L.w, L.h, 9, 1);
  ctx.restore();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.25;
  strokeSegments(ctx, L, holeOutline(g, sc.mask));

  if (sc.field !== 'coupling') {
    ctx.strokeStyle = 'rgba(246,239,236,.55)';
    ctx.setLineDash([2, 4]);
    for (const r of sc.config.regions) if (r.kind === 'coupling') { shapePath(ctx, L, r.shape); ctx.stroke(); }
    ctx.setLineDash([]);
  }

  if (sc.field === 'activation' && sc.overlays.isochrones && sc.scale.hi > sc.scale.lo) {
    const step = niceStep(sc.scale.hi - sc.scale.lo, 9);
    ctx.strokeStyle = 'rgba(15,13,13,.7)';
    ctx.lineWidth = 1;
    for (let t = step; t < sc.scale.hi; t += step) strokeSegments(ctx, L, contourSegments(g, sc.first, t, sc.mask));
  }
  if (sc.overlays.recovery) {
    ctx.strokeStyle = '#8FC3DA';
    ctx.lineWidth = 1.25;
    strokeSegments(ctx, L, contourSegments(g, sc.v, 1, sc.mask));
  }
  if (sc.overlays.earlier && sc.field === 'u') sc.earlier?.forEach((u, i) => {
    ctx.strokeStyle = INK;
    ctx.globalAlpha = 0.5 - 0.09 * i;
    const path = earlierPath(g, u, sc.config.analysis.threshold, sc.mask);
    ctx.save();
    ctx.translate(L.x, L.y + L.h);
    ctx.scale(L.s, -L.s);
    ctx.lineWidth = 1 / L.s;
    ctx.setLineDash([5 / L.s, 4 / L.s]);
    ctx.stroke(path);
    ctx.restore();
    ctx.setLineDash([]);
    ctx.globalAlpha = 1;
  });
  if (sc.overlays.front) {
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2;
    strokeSegments(ctx, L, contourSegments(g, sc.u, sc.config.analysis.threshold, sc.mask));
  }

  if (sc.overlays.stimuli) for (const s of sc.stimuli) {
    shapePath(ctx, L, s.shape);
    ctx.lineWidth = s.active ? 2 : 1;
    ctx.setLineDash(s.active ? [] : [5, 4]);
    ctx.strokeStyle = s.active ? '#FFFFFF' : 'rgba(246,239,236,.6)';
    ctx.stroke();
    ctx.setLineDash([]);
  }
  if (sc.draft) {
    shapePath(ctx, L, sc.draft);
    ctx.fillStyle = 'rgba(246,239,236,.18)';
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }
  ctx.restore();

  if (sc.overlays.tips) {
    ctx.strokeStyle = ctx.fillStyle = TIP;
    ctx.lineWidth = 2;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    sc.tipPath?.forEach((p, i, all) => {
      const jump = i === 0 || Math.hypot(p.x - all[i - 1].x, p.y - all[i - 1].y) > 4;
      ctx[jump ? 'moveTo' : 'lineTo'](...L.toPx(p.x, p.y));
    });
    ctx.stroke();
    for (const p of sc.tips) { ctx.beginPath(); ctx.arc(...L.toPx(p.x, p.y), 5, 0, 2 * Math.PI); ctx.fill(); }
  }
  if (sc.overlays.electrodes) {
    for (const [name, e] of [['−', sc.lead.a], ['+', sc.lead.b]] as const) {
      const [x, y] = L.toPx(e.x, e.y);
      ctx.beginPath();
      ctx.arc(x, y, 9, 0, 2 * Math.PI);
      ctx.fillStyle = 'rgba(15,13,13,.8)';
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
    ctx.strokeStyle = INK;
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.fillStyle = PAGE;
    ctx.fill();
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    tag(ctx, p.id, x + 11, y - 7);
  }
  if (sc.crosshair) {
    const [x, y] = L.toPx(sc.crosshair.x, sc.crosshair.y);
    ctx.strokeStyle = 'rgba(246,239,236,.75)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (const [a, b] of [[4, 11], [-4, -11]]) { ctx.moveTo(x + a, y); ctx.lineTo(x + b, y); ctx.moveTo(x, y + a); ctx.lineTo(x, y + b); }
    ctx.stroke();
  }

  ctx.strokeStyle = INK;
  ctx.lineWidth = 2;
  ctx.strokeRect(L.x, L.y, L.w, L.h);
  ctx.strokeStyle = LINE_2;
  ctx.lineWidth = 1;
  ctx.fillStyle = INK_2;
  ctx.font = `${sc.compact ? 11 : 12.5}px ${SANS}`;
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
  if (!sc.compact) dimension(ctx, L.x, L.x + L.w, L.y - 22, `width ${+domain.Lx.toFixed(1)}`, 1);

  const bx = L.x + L.w + 12;
  const bw = 10;
  const { lo, hi, map } = sc.scale;
  const grad = ctx.createLinearGradient(0, L.y + L.h, 0, L.y);
  for (let q = 0; q <= 32; q++) grad.addColorStop(q / 32, css(map, q / 32));
  ctx.fillStyle = grad;
  ctx.fillRect(bx, L.y, bw, L.h);
  ctx.strokeStyle = LINE_2;
  ctx.strokeRect(bx - 0.5, L.y - 0.5, bw + 1, L.h + 1);
  ctx.font = `${sc.compact ? 11 : 12.5}px ${SANS}`;
  ctx.fillStyle = INK_2;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  const cs = niceStep(hi - lo, 5);
  for (let t = Math.ceil(lo / cs - 1e-9) * cs; t <= hi + 1e-9; t += cs) {
    const y = L.y + L.h * (1 - (t - lo) / (hi - lo));
    ctx.fillText(fmt(t, cs), bx + bw + 5, Math.min(L.y + L.h - 5, Math.max(L.y + 5, y)));
  }
  if (sc.range && sc.range.max > hi * 1.02) {
    ctx.fillStyle = WARN;
    ctx.fillText(`▲${sc.range.max.toFixed(2)}`, bx - 1, L.y + 22);
  }
  ctx.restore();
  return L;
}

export function scaleFor(kind: FieldKind, uMap: ColorMapName, o: { tMax: number; Dmax: number }): Scale {
  switch (kind) {
    case 'u': return { lo: 0, hi: 1, map: uMap, label: 'u (normalized)' };
    case 'v': return { lo: 0, hi: 2.2, map: 'ice', label: 'v (dimensionless)' };
    case 'activation': return { lo: 0, hi: Math.max(1, o.tMax), map: 'ember', label: 't (model time)' };
    case 'coupling': return { lo: 0, hi: Math.max(0.1, o.Dmax), map: 'ice', label: 'D (length²/time)' };
  }
}
