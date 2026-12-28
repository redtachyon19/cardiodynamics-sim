import { HATCH, INK, PAGE, SANS } from './theme.ts';

type Ctx = CanvasRenderingContext2D;

export function text(ctx: Ctx, s: string, x: number, y: number, size: number, colour: string, align: CanvasTextAlign = 'left', weight = 400): void {
  ctx.font = `${weight} ${size}px ${SANS}`;
  ctx.textAlign = align;
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = colour;
  ctx.fillText(s, x, y);
}

export function dimension(ctx: Ctx, x0: number, x1: number, y: number, label: string, unit: number, colour = INK): void {
  ctx.strokeStyle = ctx.fillStyle = colour;
  ctx.lineWidth = unit;
  ctx.setLineDash([]);
  ctx.beginPath();
  ctx.moveTo(x0, y); ctx.lineTo(x1, y);
  for (const x of [x0, x1]) { ctx.moveTo(x, y - 7 * unit); ctx.lineTo(x, y + 7 * unit); }
  ctx.stroke();
  ctx.beginPath();
  for (const [x, d] of [[x0, 1], [x1, -1]]) { ctx.moveTo(x, y); ctx.lineTo(x + 9 * d * unit, y - 3.5 * unit); ctx.lineTo(x + 9 * d * unit, y + 3.5 * unit); ctx.closePath(); }
  ctx.fill();
  ctx.font = `400 ${14 * unit}px ${SANS}`;
  const w = ctx.measureText(label).width + 20 * unit;
  ctx.fillStyle = PAGE;
  ctx.fillRect((x0 + x1 - w) / 2, y - 10 * unit, w, 20 * unit);
  text(ctx, label, (x0 + x1) / 2, y + 5 * unit, 14 * unit, colour, 'center');
}

export function hatch(ctx: Ctx, x: number, y: number, w: number, h: number, gap: number, width: number): void {
  ctx.strokeStyle = HATCH;
  ctx.lineWidth = width;
  ctx.beginPath();
  for (let q = x - h; q < x + w; q += gap) { ctx.moveTo(q, y + h); ctx.lineTo(q + h, y); }
  ctx.stroke();
}
