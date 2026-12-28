import { gradientStops } from '../../shared/colorMaps.ts';
import { dimension, hatch, text } from '../../shared/draw.ts';
import { COLD, DARK_TEXT, HOT, INK, INK_2, LINE, LINE_2, PAGE } from '../../shared/theme.ts';
import { THROAT, TOTAL, wall } from '../model/artery.ts';
import { GRID, type FlowSettings } from '../model/experiments.ts';
import type { FlowFrame } from '../worker/protocol.ts';
import { paintArtery, sample, speedRange, type View } from './field.ts';
import type { Particles } from './particles.ts';

export type Zoom = 'close' | 'whole';
export type Lines = 'particles' | 'streamlines';

export function drawFlow(ctx: CanvasRenderingContext2D, w: number, h: number, dpr: number, frame: FlowFrame, settings: FlowSettings, zoom: Zoom, lines: Lines, particles: Particles): void {
  const [from, to] = zoom === 'close' ? [3, 12] : [0, TOTAL];
  const small = w < 700 * dpr;
  const left = (small ? 32 : 40) * dpr, right = (small ? 6 : 12) * dpr;
  const bank = (small ? 10 : 24) * dpr, head = (small ? 6 : 44) * dpr;
  const scale = Math.min((w - left - right) / (to - from), h * 0.215);
  const span = (to - from) * scale;
  const view: View = { left: left + (w - left - right - span) / 2, middle: head + bank + scale, scale, from, to };
  const top = speedRange(settings);
  const image = ctx.createImageData(w, h);
  paintArtery(image.data, w, h, frame, settings, top, view);
  ctx.putImageData(image, 0, 0);
  const X = (x: number) => view.left + (x - from) * scale;
  const edge = (sign: number) => { for (let q = 0; q <= 200; q++) { const x = from + ((to - from) * q) / 200; ctx.lineTo(X(x), view.middle + sign * wall(settings, x).r * scale); } };

  ctx.save();
  ctx.beginPath();
  ctx.rect(view.left, 0, span, h);
  ctx.clip();
  for (const sign of [-1, 1]) {
    ctx.save();
    ctx.beginPath();
    edge(sign);
    ctx.lineTo(X(to), view.middle + sign * (scale + bank));
    ctx.lineTo(X(from), view.middle + sign * (scale + bank));
    ctx.clip();
    hatch(ctx, view.left, sign < 0 ? view.middle - scale - bank : view.middle, span, scale + bank, 9 * dpr, dpr);
    ctx.restore();
  }
  ctx.lineCap = 'round';
  if (lines === 'particles') {
    const { path, trail, count } = particles;
    ctx.strokeStyle = '#F6EFEC50';
    ctx.lineWidth = 1.1 * dpr;
    ctx.beginPath();
    for (let k = 0; k < count; k++) {
      const a = k * trail * 2;
      ctx.moveTo(X(path[a]) + 0.01, view.middle - path[a + 1] * scale);
      for (let t = 0; t < trail; t++) ctx.lineTo(X(path[a + 2 * t]), view.middle - path[a + 2 * t + 1] * scale);
    }
    ctx.stroke();
  } else drawStreamlines(ctx, dpr, frame, settings, view);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2 * dpr;
  for (const sign of [-1, 1]) { ctx.beginPath(); edge(sign); ctx.stroke(); }
  ctx.lineWidth = dpr;
  ctx.globalAlpha = 0.6;
  ctx.setLineDash([22, 5, 4, 5].map((q) => q * dpr));
  ctx.beginPath(); ctx.moveTo(X(from), view.middle); ctx.lineTo(X(to), view.middle); ctx.stroke();
  ctx.setLineDash([]);
  ctx.globalAlpha = 1;

  const large = scale > 90 * dpr;
  const every = large ? 1.25 : 2.5, reach = (0.48 * every) / top;
  for (let x = THROAT - every * Math.floor((THROAT - from - 0.2) / every); x < to - 0.5; x += every) {
    const R = wall(settings, x).r;
    const at = (eta: number) => X(x) + sample(frame.axial, x, Math.abs(eta)) * reach * scale;
    ctx.beginPath();
    ctx.moveTo(X(x), view.middle - R * scale);
    for (let q = -30; q <= 30; q++) ctx.lineTo(at(q / 30), view.middle + (q / 30) * R * scale);
    ctx.lineTo(X(x), view.middle + R * scale);
    ctx.closePath();
    ctx.fillStyle = `${PAGE}78`;
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.7 * dpr;
    ctx.stroke();
    if (!large) continue;
    ctx.globalAlpha = 0.75;
    ctx.lineWidth = dpr;
    ctx.beginPath();
    for (let q = -6; q <= 6; q++) { const y = view.middle + (q / 7) * R * scale; ctx.moveTo(X(x), y); ctx.lineTo(at(q / 7), y); }
    ctx.stroke();
    ctx.globalAlpha = 1;
  }
  ctx.restore();

  const fast = frame.axial.reduce((m, u) => Math.max(m, u), 0);
  if (large) {
    const x = X(THROAT + 0.925), local = sample(frame.axial, THROAT + 0.925, 0);
    const colour = local / top > 0.6 ? DARK_TEXT : INK;
    text(ctx, `${fast.toFixed(1)} ×`, x, view.middle - 9 * dpr, 20 * dpr, colour, 'center', 600);
    if (scale > 125 * dpr) text(ctx, 'mean speed', x, view.middle + 20 * dpr, 13.5 * dpr, colour, 'center', 600);
    const mid = THROAT + 2.5 * every;
    let edgeOfBack = 1;
    while (edgeOfBack > 0.5 && sample(frame.axial, mid, edgeOfBack - 0.02) < 0) edgeOfBack -= 0.02;
    if ((1 - edgeOfBack) * scale > 19 * dpr && scale > 120 * dpr) text(ctx, 'flow runs backwards', X(mid) + 6 * dpr, view.middle + scale - 8 * dpr, 13.5 * dpr, '#C4E6F3', 'center', 600);
  }
  if (settings.narrowing > 0 && !small) {
    const a = X(THROAT - settings.length / 2), b = X(THROAT + settings.length / 2);
    dimension(ctx, a, b, 14 * dpr, `narrowing, ${+settings.length.toFixed(1)} R`, dpr);
    if (settings.narrowing * scale > 34 * dpr) {
      const label = settings.narrowing === 0.5 ? 'half the width is lost' : `${Math.round(100 * settings.narrowing)}% of the width is lost`;
      ctx.font = `600 ${14 * dpr}px sans-serif`;
      const half = ctx.measureText(label).width / 2 + 8 * dpr, y = view.middle - scale + 8 * dpr;
      ctx.fillStyle = PAGE;
      ctx.fillRect(X(THROAT) - half, y - 16 * dpr, 2 * half, 23 * dpr);
      text(ctx, label, X(THROAT), y, 14 * dpr, INK, 'center', 600);
    }
  }
  if (!small) speedKey(ctx, X(to), 19 * dpr, dpr, top);

  const start = view.middle + scale + bank + 32 * dpr, foot = 26 * dpr;
  const each = (h - start - foot) / 2;
  const curve = { ctx, dpr, view, X, small, height: each - 32 * dpr };
  profile({ ...curve, y: start, values: frame.force, title: 'Wall shear stress', colour: HOT, unit: 1, split: true, note: 'max' });
  const drop = Float32Array.from(frame.pressure, (p) => p * settings.reynolds / 16);
  profile({ ...curve, y: start + each, values: drop, title: 'Pressure on the axis', colour: INK, unit: 5, split: false, note: settings.pulse === 0 && settings.narrowing > 0.15 ? 'min' : null });
  ctx.strokeStyle = LINE_2;
  ctx.lineWidth = dpr;
  for (let x = Math.ceil(from); x <= to; x += to - from > 15 || small ? 2 : 1) {
    ctx.beginPath(); ctx.moveTo(X(x), h - 20 * dpr); ctx.lineTo(X(x), h - 15 * dpr); ctx.stroke();
    text(ctx, String(x), X(x), h - 2 * dpr, 12.5 * dpr, INK_2, x === to ? 'right' : 'center');
  }
  text(ctx, 'distance in radii, R', X(to), h - 25 * dpr, 12.5 * dpr, INK_2, 'right');
}

function speedKey(ctx: CanvasRenderingContext2D, right: number, y: number, dpr: number, top: number): void {
  const label = `${top} × mean`;
  text(ctx, label, right, y, 13 * dpr, INK_2, 'right');
  const x1 = right - ctx.measureText(label).width - 8 * dpr, x0 = x1 - 110 * dpr, xb = x0 - 26 * dpr;
  for (const [a, b, map] of [[xb, x0, 'ice'], [x0, x1, 'ember']] as const) {
    const fill = ctx.createLinearGradient(map === 'ice' ? b : a, 0, map === 'ice' ? a : b, 0);
    gradientStops(map, map === 'ice' ? 0.45 : 1).forEach((c, i, all) => fill.addColorStop(i / (all.length - 1), c));
    ctx.fillStyle = fill;
    ctx.fillRect(a, y - 9 * dpr, b - a, 9 * dpr);
  }
  text(ctx, 'backwards', xb - 8 * dpr, y, 13 * dpr, INK_2, 'right');
}

function drawStreamlines(ctx: CanvasRenderingContext2D, dpr: number, frame: FlowFrame, settings: FlowSettings, view: View): void {
  const { nx, nr } = GRID;
  const wallValue = frame.stream[nr];
  const levels = [0.04, 0.12, 0.25, 0.4, 0.56, 0.72, 0.86, 0.96, 1.004, 1.015, 1.03].map((f) => f * wallValue);
  const at = (i: number, j: number) => frame.stream[i * (nr + 1) + j];
  const px = (i: number) => view.left + ((i * TOTAL) / nx - view.from) * view.scale;
  const R = Array.from({ length: nx + 1 }, (_, i) => wall(settings, (i * TOTAL) / nx).r);
  ctx.strokeStyle = '#F6EFEC90';
  ctx.lineWidth = 1.3 * dpr;
  ctx.beginPath();
  for (let i = 0; i < nx; i++) for (let j = 0; j < nr; j++) {
    const corner = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]] as const;
    const value = corner.map(([a, b]) => at(a, b));
    for (const L of levels) {
      const hit: [number, number][] = [];
      for (let q = 0; q < 4; q++) {
        const p = (q + 1) % 4;
        if (value[q] < L === value[p] < L) continue;
        const f = (L - value[q]) / (value[p] - value[q]);
        const y = (c: readonly [number, number]) => (c[1] / nr) * R[c[0]];
        hit.push([px(corner[q][0]) + f * (px(corner[p][0]) - px(corner[q][0])), (y(corner[q]) + f * (y(corner[p]) - y(corner[q]))) * view.scale]);
      }
      for (let q = 0; q + 1 < hit.length; q += 2) for (const sign of [-1, 1]) {
        ctx.moveTo(hit[q][0], view.middle + sign * hit[q][1]);
        ctx.lineTo(hit[q + 1][0], view.middle + sign * hit[q + 1][1]);
      }
    }
  }
  ctx.stroke();
}

function profile(p: {
  ctx: CanvasRenderingContext2D; dpr: number; view: View; X: (x: number) => number; y: number; height: number; small: boolean;
  values: Float32Array; title: string; colour: string; unit: number; split: boolean; note: 'max' | 'min' | null;
}): void {
  const { ctx, dpr, view, X, y, height, values } = p;
  if (height < 20 * dpr) return;
  const { nx } = GRID;
  const i0 = Math.ceil((view.from / TOTAL) * nx), i1 = Math.floor((view.to / TOTAL) * nx);
  let lo = 0, hi = p.unit, low = i0, high = i0;
  for (let i = i0; i <= i1; i++) {
    lo = Math.min(lo, values[i]); hi = Math.max(hi, values[i]);
    if (values[i] < values[low]) low = i;
    if (values[i] > values[high]) high = i;
  }
  const raw = (hi - lo) / 3, power = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 5, 10].map((m) => m * power).find((s) => s >= raw)!;
  const Y = (v: number) => y + height * (1 - (v - lo) / (hi - lo));
  ctx.lineWidth = dpr;
  for (let v = Math.ceil(lo / step) * step; v <= hi; v += step) {
    ctx.strokeStyle = Math.abs(v) < step / 2 ? LINE_2 : LINE;
    ctx.beginPath(); ctx.moveTo(X(view.from), Y(v)); ctx.lineTo(X(view.to), Y(v)); ctx.stroke();
    text(ctx, String(+v.toPrecision(3)).replace('-', '−'), X(view.from) - 7 * dpr, Y(v) + 4 * dpr, 12 * dpr, INK_2, 'right');
  }
  const line = (colour: string, top: number, bottom: number) => {
    ctx.save();
    ctx.beginPath(); ctx.rect(X(view.from), top, X(view.to) - X(view.from), bottom - top); ctx.clip();
    ctx.strokeStyle = colour;
    ctx.lineWidth = 2.2 * dpr;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    for (let i = Math.max(0, i0 - 1); i <= Math.min(nx, i1 + 1); i++) ctx.lineTo(X((i * TOTAL) / nx), Y(values[i]));
    ctx.stroke();
    ctx.restore();
  };
  const end = y + height + 3 * dpr;
  line(p.colour, y - 3 * dpr, p.split ? Y(0) : end);
  if (p.split) line(COLD, Y(0), end);
  text(ctx, p.title, X(view.from), y - 9 * dpr, 14 * dpr, INK, 'left', 600);
  const i = p.note === 'max' ? high : low;
  if (!p.note || (p.note === 'max' && values[i] < 1.3)) return;
  const x = X((i * TOTAL) / nx);
  ctx.fillStyle = p.colour;
  ctx.beginPath(); ctx.arc(x, Y(values[i]), 4 * dpr, 0, 7); ctx.fill();
  if (p.note === 'max') text(ctx, `${values[i].toFixed(1)} × healthy`, x + Math.max(26 * dpr, 0.28 * view.scale), Y(values[i]) + 5 * dpr, 14 * dpr, INK);
  else if (!p.small) text(ctx, 'lowest pressure', x + 12 * dpr, Y(values[i]) - 14 * dpr, 14 * dpr, INK);
}
