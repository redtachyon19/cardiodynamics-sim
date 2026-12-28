import { lut, type ColorMapName } from '../../shared/colorMaps.ts';

export interface Paint { values: ArrayLike<number>; cells: number; range: [number, number]; map: ColorMapName }
export interface Placement { scale: number; left: number; bottom: number }

export function placement(width: number, height: number, size: number, margin = 0.1): Placement {
  const scale = Math.min(width, height) / (size * (1 + 2 * margin));
  return { scale, left: (width - size * scale) / 2, bottom: (height + size * scale) / 2 };
}

export function paintSheet(
  rgba: Uint8ClampedArray, width: number, height: number, positions: ArrayLike<number>, n: number, paint: Paint, place: Placement,
): void {
  const { values, cells, range: [lo, hi], map } = paint;
  const table = lut(map);
  const colour = (s: number, t: number, o: number) => {
    const gx = Math.min(cells - 1, Math.max(0, s * cells - 0.5)), gy = Math.min(cells - 1, Math.max(0, t * cells - 0.5));
    const i = Math.min(cells - 2, Math.floor(gx)), j = Math.min(cells - 2, Math.floor(gy));
    const fx = gx - i, fy = gy - j, c = j * cells + i;
    const v = (1 - fy) * ((1 - fx) * values[c] + fx * values[c + 1]) + fy * ((1 - fx) * values[c + cells] + fx * values[c + cells + 1]);
    const k = Math.round(Math.min(1, Math.max(0, (v - lo) / (hi - lo))) * 255) * 4;
    rgba[o] = table[k]; rgba[o + 1] = table[k + 1]; rgba[o + 2] = table[k + 2]; rgba[o + 3] = 255;
  };
  const X = (q: number) => place.left + positions[2 * q] * place.scale;
  const Y = (q: number) => place.bottom - positions[2 * q + 1] * place.scale;
  const triangle = (a: number, b: number, c: number) => {
    const ax = X(a), ay = Y(a), bx = X(b), by = Y(b), cx = X(c), cy = Y(c);
    const area = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay);
    if (area === 0) return;
    const s = (q: number) => (q % (n + 1)) / n, t = (q: number) => Math.floor(q / (n + 1)) / n;
    const sa = s(a), sb = s(b), sc = s(c), ta = t(a), tb = t(b), tc = t(c);
    const x0 = Math.max(0, Math.ceil(Math.min(ax, bx, cx) - 0.5)), x1 = Math.min(width - 1, Math.floor(Math.max(ax, bx, cx) - 0.5));
    const y0 = Math.max(0, Math.ceil(Math.min(ay, by, cy) - 0.5)), y1 = Math.min(height - 1, Math.floor(Math.max(ay, by, cy) - 0.5));
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const px = x + 0.5, py = y + 0.5;
      const wb = ((px - ax) * (cy - ay) - (cx - ax) * (py - ay)) / area;
      const wc = ((bx - ax) * (py - ay) - (px - ax) * (by - ay)) / area;
      const wa = 1 - wb - wc;
      if (wa < -1e-9 || wb < -1e-9 || wc < -1e-9) continue;
      colour(wa * sa + wb * sb + wc * sc, wa * ta + wb * tb + wc * tc, (y * width + x) * 4);
    }
  };
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const q = j * (n + 1) + i;
    triangle(q, q + 1, q + n + 2);
    triangle(q, q + n + 2, q + n + 1);
  }
}
