import { INK, INK_2, LINE, LINE_2, MONO, PROBE_COLORS, SANS, WARN } from '../../shared/theme.ts';
import { TOTAL, wall } from '../model/artery.ts';
import { GRID, type FlowSettings } from '../model/experiments.ts';
import type { FlowFrame } from '../worker/protocol.ts';
import { paintArtery, speedRange, type View } from './field.ts';
import type { Particles } from './particles.ts';

export type Zoom = 'close' | 'whole';
export type Lines = 'particles' | 'streamlines';

export function drawFlow(ctx: CanvasRenderingContext2D, w: number, h: number, dpr: number, frame: FlowFrame, settings: FlowSettings, zoom: Zoom, lines: Lines, particles: Particles): void {
  const [from, to] = zoom === 'close' ? [2.5, 13.5] : [0, TOTAL];
  const left = 52 * dpr, right = 16 * dpr;
  const scale = Math.min((w - left - right) / (to - from), (h * 0.44) / 2.2);
  const span = (to - from) * scale;
  const view: View = { left: left + (w - left - right - span) / 2, middle: 14 * dpr + 1.1 * scale, scale, from, to };
  const image = ctx.createImageData(w, h);
  paintArtery(image.data, w, h, frame, settings, speedRange(settings), view);
  ctx.putImageData(image, 0, 0);
  const X = (x: number) => view.left + (x - from) * scale;
  const edge = (sign: number) => { for (let q = 0; q <= 200; q++) { const x = from + ((to - from) * q) / 200; ctx.lineTo(X(x), view.middle + sign * wall(settings, x).r * scale); } };

  ctx.save();
  ctx.beginPath();
  ctx.rect(view.left, 0, span, h);
  ctx.clip();
  ctx.lineCap = 'round';
  if (lines === 'particles') {
    const { path, trail, count } = particles;
    ctx.strokeStyle = '#FFFFFF99';
    ctx.lineWidth = 1.7 * dpr;
    ctx.beginPath();
    for (let k = 0; k < count; k++) {
      const a = k * trail * 2;
      ctx.moveTo(X(path[a]) + 0.01, view.middle - path[a + 1] * scale);
      for (let t = 0; t < trail; t++) ctx.lineTo(X(path[a + 2 * t]), view.middle - path[a + 2 * t + 1] * scale);
    }
    ctx.stroke();
  } else drawStreamlines(ctx, dpr, frame, settings, view);
  ctx.strokeStyle = '#D9776C';
  ctx.lineWidth = 3.5 * dpr;
  for (const sign of [-1, 1]) { ctx.beginPath(); edge(sign); ctx.stroke(); }
  ctx.restore();

  const top = view.middle + 1.1 * scale + 30 * dpr;
  const each = (h - top + 8 * dpr) / 2;
  const plot = { ctx, dpr, view, X, height: each - 46 * dpr };
  profile({ ...plot, y: top, values: frame.force, title: 'Rubbing force on the wall, compared with a healthy artery', colour: PROBE_COLORS[1], unit: 1, warnBelow: true });
  const drop = Float32Array.from(frame.pressure, (p) => p * settings.reynolds / 16);
  profile({ ...plot, y: top + each, values: drop, title: 'Pressure along the middle, one unit = the loss over one radius of healthy artery', colour: PROBE_COLORS[0], unit: 5, warnBelow: false });
  ctx.fillStyle = INK_2;
  ctx.font = `${11 * dpr}px ${SANS}`;
  ctx.textAlign = 'center';
  ctx.fillText('distance along the artery (radii)', view.left + span / 2, h - 5 * dpr);
}

function drawStreamlines(ctx: CanvasRenderingContext2D, dpr: number, frame: FlowFrame, settings: FlowSettings, view: View): void {
  const { nx, nr } = GRID;
  const wallValue = frame.stream[nr];
  const levels = [0.04, 0.12, 0.25, 0.4, 0.56, 0.72, 0.86, 0.96, 1.004, 1.015, 1.03].map((f) => f * wallValue);
  const at = (i: number, j: number) => frame.stream[i * (nr + 1) + j];
  const px = (i: number) => view.left + ((i * TOTAL) / nx - view.from) * view.scale;
  const R = Array.from({ length: nx + 1 }, (_, i) => wall(settings, (i * TOTAL) / nx).r);
  ctx.strokeStyle = '#FFFFFFB0';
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
  ctx: CanvasRenderingContext2D; dpr: number; view: View; X: (x: number) => number; y: number; height: number;
  values: Float32Array; title: string; colour: string; unit: number; warnBelow: boolean;
}): void {
  const { ctx, dpr, view, X, y, height, values } = p;
  if (height < 20 * dpr) return;
  const { nx } = GRID;
  const i0 = Math.ceil((view.from / TOTAL) * nx), i1 = Math.floor((view.to / TOTAL) * nx);
  let lo = 0, hi = p.unit;
  for (let i = i0; i <= i1; i++) { lo = Math.min(lo, values[i]); hi = Math.max(hi, values[i]); }
  const raw = (hi - lo) / 5, power = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 5, 10].map((m) => m * power).find((s) => s >= raw)!;
  lo = Math.floor(lo / step) * step; hi = Math.ceil(hi / step) * step;
  const Y = (v: number) => y + height * (1 - (v - lo) / (hi - lo));
  ctx.font = `${12 * dpr}px ${SANS}`;
  ctx.textAlign = 'left';
  ctx.fillStyle = INK;
  ctx.fillText(p.title, X(view.from), y - 8 * dpr);
  ctx.font = `${11 * dpr}px ${MONO}`;
  ctx.lineWidth = dpr;
  ctx.fillStyle = INK_2;
  ctx.textAlign = 'right';
  for (let v = lo; v <= hi + step / 2; v += step) {
    ctx.strokeStyle = Math.abs(v) < step / 2 ? LINE_2 : LINE;
    ctx.beginPath(); ctx.moveTo(X(view.from), Y(v)); ctx.lineTo(X(view.to), Y(v)); ctx.stroke();
    ctx.fillText(String(+v.toPrecision(3)), X(view.from) - 6 * dpr, Y(v) + 4 * dpr);
  }
  ctx.textAlign = 'center';
  for (let x = Math.ceil(view.from); x <= view.to; x += view.to - view.from > 15 ? 2 : 1) {
    ctx.strokeStyle = LINE;
    ctx.beginPath(); ctx.moveTo(X(x), y); ctx.lineTo(X(x), y + height); ctx.stroke();
    ctx.fillText(String(x), X(x), y + height + 14 * dpr);
  }
  const line = (colour: string, bottom: number, height2: number) => {
    ctx.save();
    ctx.beginPath(); ctx.rect(X(view.from), bottom, X(view.to) - X(view.from), height2); ctx.clip();
    ctx.strokeStyle = colour;
    ctx.lineWidth = 2 * dpr;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    for (let i = Math.max(0, i0 - 1); i <= Math.min(nx, i1 + 1); i++) ctx.lineTo(X((i * TOTAL) / nx), Y(values[i]));
    ctx.stroke();
    ctx.restore();
  };
  line(p.colour, y - dpr, p.warnBelow ? Y(0) - y + dpr : height + 2 * dpr);
  if (p.warnBelow) line(WARN, Y(0), y + height - Y(0) + dpr);
}
