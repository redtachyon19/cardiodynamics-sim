import { deflateSync, crc32 } from 'node:zlib';
import { writeFileSync } from 'node:fs';
import type { SimulationEngine } from '../../src/electricity/model/engine.ts';
import { lut, type ColorMapName } from '../../src/shared/colorMaps.ts';

export interface Raster { w: number; h: number; rgb: Uint8Array }

export function rasterField(e: SimulationEngine, size: number, map: ColorMapName = 'ember'): Raster {
  const { nx, ny } = e.grid;
  const h = Math.round((size * ny) / nx);
  const rgb = new Uint8Array(size * h * 3);
  const table = lut(map);
  for (let y = 0; y < h; y++) for (let x = 0; x < size; x++) {
    const gx = Math.min(nx - 1, Math.max(0, ((x + 0.5) / size) * nx - 0.5));
    const gy = Math.min(ny - 1, Math.max(0, ((h - y - 0.5) / h) * ny - 0.5));
    const i = Math.min(nx - 2, Math.floor(gx)), j = Math.min(ny - 2, Math.floor(gy));
    const fx = gx - i, fy = gy - j;
    const c = j * nx + i;
    const o = (y * size + x) * 3;
    if (!e.tissue.mask[Math.round(gy) * nx + Math.round(gx)]) {
      rgb.set((x + y) % 8 < 2 ? [90, 79, 75] : [23, 20, 19], o);
      continue;
    }
    const at = (f: ArrayLike<number>) => (1 - fy) * ((1 - fx) * f[c] + fx * f[c + 1]) + fy * ((1 - fx) * f[c + nx] + fx * f[c + nx + 1]);
    const u = at(e.u), a = Math.min(1, Math.max(0, at(e.v)) / 1.6) * Math.min(1, Math.max(0, 1 - 4 * u));
    const k = Math.round(Math.min(1, Math.max(0, u)) * 255) * 4;
    rgb.set([0x23, 0x50, 0x62].map((to, q) => Math.round(table[k + q] + a * (to - table[k + q]))), o);
  }
  return { w: size, h, rgb };
}

export function blank(w: number, h: number): Uint8ClampedArray {
  const rgba = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < rgba.length; i += 4) rgba.set([15, 13, 13, 255], i);
  return rgba;
}

export const toRaster = (rgba: Uint8ClampedArray, w: number, h: number): Raster =>
  ({ w, h, rgb: Uint8Array.from({ length: w * h * 3 }, (_, i) => rgba[Math.floor(i / 3) * 4 + (i % 3)]) });

export function montage(frames: Raster[], gap = 8): Raster {
  const h = frames[0].h;
  const w = frames.reduce((s, f) => s + f.w, 0) + gap * (frames.length - 1);
  const rgb = new Uint8Array(w * h * 3);
  for (let q = 0; q < rgb.length; q += 3) rgb.set([15, 13, 13], q);
  let x0 = 0;
  for (const f of frames) {
    for (let y = 0; y < h; y++) rgb.set(f.rgb.subarray(y * f.w * 3, (y + 1) * f.w * 3), (y * w + x0) * 3);
    x0 += f.w + gap;
  }
  return { w, h, rgb };
}

export function shrink(f: Raster): Raster {
  const w = f.w >> 1, h = f.h >> 1, rgb = new Uint8Array(w * h * 3);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) for (let c = 0; c < 3; c++) {
    const at = (a: number, b: number) => f.rgb[((2 * y + b) * f.w + 2 * x + a) * 3 + c];
    rgb[(y * w + x) * 3 + c] = (at(0, 0) + at(1, 0) + at(0, 1) + at(1, 1)) / 4;
  }
  return { w, h, rgb };
}

export function writePng(path: string, { w, h, rgb }: Raster): void {
  const raw = Buffer.alloc((w * 3 + 1) * h);
  for (let y = 0; y < h; y++) Buffer.from(rgb.buffer, y * w * 3, w * 3).copy(raw, y * (w * 3 + 1) + 1);
  const chunk = (type: string, data: Buffer) => {
    const body = Buffer.concat([Buffer.from(type), data]);
    const out = Buffer.alloc(body.length + 8);
    out.writeUInt32BE(data.length, 0);
    body.copy(out, 4);
    out.writeUInt32BE(crc32(body), body.length + 4);
    return out;
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr.set([8, 2, 0, 0, 0], 8);
  writeFileSync(path, Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0)),
  ]));
}

export function stroke(rgba: Uint8ClampedArray, w: number, h: number, points: number[][]): void {
  for (let k = 1; k < points.length; k++) {
    const [[x0, y0], [x1, y1]] = [points[k - 1], points[k]];
    const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0)));
    for (let q = 0; q <= n; q++) for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const x = Math.round(x0 + ((x1 - x0) * q) / n) + dx, y = Math.round(y0 + ((y1 - y0) * q) / n) + dy;
      if (x >= 0 && x < w && y >= 0 && y < h) rgba.set([246, 239, 236, 255], 4 * (y * w + x));
    }
  }
}
