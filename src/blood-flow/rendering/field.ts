import { lut } from '../../shared/colorMaps.ts';
import { TOTAL, wall, type ArteryShape } from '../model/artery.ts';
import { GRID, type FlowSettings } from '../model/experiments.ts';
import type { FlowFrame } from '../worker/protocol.ts';

export interface View { left: number; middle: number; scale: number; from: number; to: number }

export const speedRange = (s: FlowSettings): number => Math.ceil(10 * Math.max(2, 1.3 / (1 - s.narrowing) ** 2) * (1 + s.pulse)) / 10;

export function sample(values: Float32Array, x: number, eta: number): number {
  const { nx, nr } = GRID;
  const gx = Math.min(nx, Math.max(0, (x / TOTAL) * nx)), gy = Math.min(nr, Math.max(0, eta * nr));
  const i = Math.min(nx - 1, Math.floor(gx)), j = Math.min(nr - 1, Math.floor(gy));
  const fx = gx - i, fy = gy - j, c = i * (nr + 1) + j;
  return (1 - fx) * ((1 - fy) * values[c] + fy * values[c + 1]) + fx * ((1 - fy) * values[c + nr + 1] + fy * values[c + nr + 2]);
}

export function paintArtery(rgba: Uint8ClampedArray, width: number, height: number, frame: FlowFrame, shape: ArteryShape, top: number, view: View): void {
  const table = lut('mako');
  const x0 = Math.max(0, Math.floor(view.left)), x1 = Math.min(width, Math.ceil(view.left + (view.to - view.from) * view.scale));
  for (let px = x0; px < x1; px++) {
    const x = view.from + (px + 0.5 - view.left) / view.scale;
    const R = wall(shape, x).r;
    const y0 = Math.max(0, Math.ceil(view.middle - R * view.scale - 0.5)), y1 = Math.min(height - 1, Math.floor(view.middle + R * view.scale - 0.5));
    for (let py = y0; py <= y1; py++) {
      const eta = Math.abs(py + 0.5 - view.middle) / (view.scale * R);
      const u = sample(frame.axial, x, eta), v = sample(frame.radial, x, eta);
      const o = (py * width + px) * 4;
      const k = Math.round(Math.min(1, Math.hypot(u, v) / top) * 255) * 4;
      rgba[o] = table[k]; rgba[o + 1] = table[k + 1]; rgba[o + 2] = table[k + 2]; rgba[o + 3] = 255;
      if (u < -0.002 && (px + py) % 6 < 2) { rgba[o] = 242; rgba[o + 1] = 184; rgba[o + 2] = 75; }
    }
  }
}
