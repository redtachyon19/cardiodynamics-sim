import { COLORMAP_ANCHORS } from './colorMapData.ts';

export type ColorMapName = keyof typeof COLORMAP_ANCHORS;
export type RGB = [number, number, number];

const cache = new Map<ColorMapName, Uint8ClampedArray>();

export function lut(name: ColorMapName): Uint8ClampedArray {
  const hit = cache.get(name);
  if (hit) return hit;
  const hex = COLORMAP_ANCHORS[name];
  const n = hex.length / 6;
  const at = (i: number, ch: number) => parseInt(hex.slice(i * 6 + ch * 2, i * 6 + ch * 2 + 2), 16);
  const out = new Uint8ClampedArray(1024);
  for (let i = 0; i < 256; i++) {
    const x = (i / 255) * (n - 1);
    const k = Math.min(n - 2, Math.floor(x));
    for (let ch = 0; ch < 3; ch++) out[i * 4 + ch] = Math.round(at(k, ch) + (x - k) * (at(k + 1, ch) - at(k, ch)));
    out[i * 4 + 3] = 255;
  }
  cache.set(name, out);
  return out;
}

export function css(name: ColorMapName, f: number): string {
  const t = lut(name);
  const i = Math.round(Math.min(1, Math.max(0, f)) * 255) * 4;
  return `rgb(${t[i]} ${t[i + 1]} ${t[i + 2]})`;
}

export function lightness([r, g, b]: RGB): number {
  const lin = (c: number) => ((c /= 255) <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  const y = 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
  return y > 0.008856 ? 116 * Math.cbrt(y) - 16 : 903.3 * y;
}

export const gradientStops = (name: ColorMapName, end = 1): string[] => Array.from({ length: 9 }, (_, i) => css(name, (end * i) / 8));
export const gradient = (name: ColorMapName): string => gradientStops(name).join(', ');
