import { dimension } from '../../shared/draw.ts';
import { COLD, INK, LINE_2, PAGE } from '../../shared/theme.ts';
import { CELLS, ELEMENTS as N, SIZE, type ContractionSettings } from '../model/experiments.ts';
import type { ContractionFrame } from '../worker/protocol.ts';
import { paintSheet, placement, type Paint } from './raster.ts';

export type Shown = 'signal' | 'tension' | 'stretch';

export function paintFor(shown: Shown, frame: ContractionFrame, s: ContractionSettings): Paint {
  if (shown === 'signal') return { values: frame.signal, cells: CELLS, range: [0, 1], map: 'ember' };
  if (shown === 'tension') return { values: frame.tension, cells: N, range: [0, Math.max(0.1, s.strength)], map: 'ember' };
  return { values: frame.stretch, cells: N, range: [0.7, 1.1], map: 'strain' };
}

export function drawSheet(ctx: CanvasRenderingContext2D, w: number, h: number, dpr: number, frame: ContractionFrame, settings: ContractionSettings, shown: Shown): void {
  const place = placement(w, h, SIZE, w < 500 * dpr ? 0.17 : 0.13);
  const image = ctx.createImageData(w, h);
  paintSheet(image.data, w, h, frame.positions, N, paintFor(shown, frame, settings), place);
  ctx.putImageData(image, 0, 0);
  const p = frame.positions;
  const X = (q: number) => place.left + p[2 * q] * place.scale, Y = (q: number) => place.bottom - p[2 * q + 1] * place.scale;
  const side = SIZE * place.scale;

  ctx.lineWidth = 1.25 * dpr;
  ctx.strokeStyle = COLD;
  ctx.setLineDash([7 * dpr, 5 * dpr]);
  ctx.strokeRect(place.left, place.bottom - side, side, side);
  ctx.setLineDash([]);

  ctx.beginPath();
  for (let i = 0; i <= N; i++) ctx.lineTo(X(i), Y(i));
  for (let j = 1; j <= N; j++) ctx.lineTo(X(j * (N + 1) + N), Y(j * (N + 1) + N));
  for (let i = N - 1; i >= 0; i--) ctx.lineTo(X(N * (N + 1) + i), Y(N * (N + 1) + i));
  for (let j = N - 1; j > 0; j--) ctx.lineTo(X(j * (N + 1)), Y(j * (N + 1)));
  ctx.closePath();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2 * dpr;
  ctx.stroke();

  const angle = (settings.fibreAngle * Math.PI) / 180;
  ctx.lineCap = 'round';
  for (const [colour, width] of [[`${PAGE}70`, 2.6], [`${INK}A0`, 1.1]] as const) {
    ctx.strokeStyle = colour;
    ctx.lineWidth = width * dpr;
    ctx.beginPath();
    for (let j = 1; j < N; j += 2) for (let i = 1; i < N; i += 2) {
      const a = j * (N + 1) + i;
      const along = [X(a + 1) - X(a - 1), Y(a + 1) - Y(a - 1)], up = [X(a + N + 1) - X(a - N - 1), Y(a + N + 1) - Y(a - N - 1)];
      const dx = 0.26 * (along[0] * Math.cos(angle) + up[0] * Math.sin(angle)), dy = 0.26 * (along[1] * Math.cos(angle) + up[1] * Math.sin(angle));
      ctx.moveTo(X(a) - dx, Y(a) - dy);
      ctx.lineTo(X(a) + dx, Y(a) + dy);
    }
    ctx.stroke();
  }

  const mean = (i: number) => { let x = 0; for (let j = 0; j <= N; j++) x += p[2 * (j * (N + 1) + i)] / (N + 1); return x; };
  const [a, b] = [mean(0), mean(N)], gap = 0.115 * side;
  dimension(ctx, place.left, place.left + side, place.bottom - side - gap, `at rest, ${SIZE}`, dpr, COLD);
  dimension(ctx, place.left + a * place.scale, place.left + b * place.scale, place.bottom + gap, `now, ${(b - a).toFixed(1)}`, dpr);

  const clamp = (x: number, dir: number) => {
    ctx.strokeStyle = LINE_2;
    ctx.lineWidth = 2 * dpr;
    ctx.beginPath();
    for (let y = place.bottom - side; y <= place.bottom; y += 11 * dpr) { ctx.moveTo(x, y); ctx.lineTo(x + dir * 9 * dpr, y + 7 * dpr); }
    ctx.stroke();
  };
  if (settings.support !== 'free') clamp(place.left, -1);
  if (settings.support === 'ends') clamp(place.left + side, 1);
}
