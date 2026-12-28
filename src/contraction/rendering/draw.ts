import { INK, INK_2, LINE_2 } from '../../shared/theme.ts';
import { CELLS, ELEMENTS as N, SIZE, type ContractionSettings } from '../model/experiments.ts';
import type { ContractionFrame } from '../worker/protocol.ts';
import { paintSheet, placement, type Paint } from './raster.ts';

export type Shown = 'signal' | 'tension' | 'stretch';

export function paintFor(shown: Shown, frame: ContractionFrame, s: ContractionSettings): Paint {
  if (shown === 'signal') return { values: frame.signal, cells: CELLS, range: [0, 1], map: 'mako' };
  if (shown === 'tension') return { values: frame.tension, cells: N, range: [0, Math.max(0.1, s.strength)], map: 'magma' };
  return { values: frame.stretch, cells: N, range: [0.7, 1.1], map: 'cividis' };
}

export function drawSheet(ctx: CanvasRenderingContext2D, w: number, h: number, dpr: number, frame: ContractionFrame, settings: ContractionSettings, shown: Shown): void {
  const place = placement(w, h, SIZE);
  const image = ctx.createImageData(w, h);
  paintSheet(image.data, w, h, frame.positions, N, paintFor(shown, frame, settings), place);
  ctx.putImageData(image, 0, 0);
  const p = frame.positions;
  const X = (q: number) => place.left + p[2 * q] * place.scale, Y = (q: number) => place.bottom - p[2 * q + 1] * place.scale;
  const side = SIZE * place.scale;

  ctx.lineWidth = 1.25 * dpr;
  ctx.strokeStyle = INK_2;
  ctx.setLineDash([5 * dpr, 5 * dpr]);
  ctx.strokeRect(place.left, place.bottom - side, side, side);
  ctx.setLineDash([]);

  ctx.beginPath();
  for (let i = 0; i <= N; i++) ctx.lineTo(X(i), Y(i));
  for (let j = 1; j <= N; j++) ctx.lineTo(X(j * (N + 1) + N), Y(j * (N + 1) + N));
  for (let i = N - 1; i >= 0; i--) ctx.lineTo(X(N * (N + 1) + i), Y(N * (N + 1) + i));
  for (let j = N - 1; j > 0; j--) ctx.lineTo(X(j * (N + 1)), Y(j * (N + 1)));
  ctx.closePath();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.75 * dpr;
  ctx.stroke();

  const angle = (settings.fibreAngle * Math.PI) / 180;
  ctx.lineCap = 'round';
  for (const [colour, width] of [['#0B1018B0', 3.2], ['#EDF3F8D0', 1.3]] as const) {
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
