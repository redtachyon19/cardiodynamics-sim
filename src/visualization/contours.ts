import type { Grid } from '../simulation/grid.ts';

/**
 * Marching-squares iso-lines through cell centres, linearly interpolated.
 * Returns x0,y0,x1,y1 quadruples in model coordinates. Squares touching a
 * non-tissue or missing (NaN) value are skipped; saddles use the mean value.
 */
export function contourSegments(
  g: Grid, data: ArrayLike<number>, level: number, mask?: ArrayLike<number>,
): number[] {
  const out: number[] = [];
  const { nx, ny, h } = g;
  for (let j = 0; j < ny - 1; j++) {
    for (let i = 0; i < nx - 1; i++) {
      const c = j * nx + i;
      const a = data[c], b = data[c + 1], d = data[c + 1 + nx], e = data[c + nx];
      const code = +(a >= level) | (+(b >= level) << 1) | (+(d >= level) << 2) | (+(e >= level) << 3);
      if (code === 0 || code === 15 || Number.isNaN(a + b + d + e)) continue;
      if (mask && !(mask[c] && mask[c + 1] && mask[c + 1 + nx] && mask[c + nx])) continue;
      const x = (i + 0.5) * h, y = (j + 0.5) * h;
      const S = () => out.push(x + (h * (level - a)) / (b - a), y);
      const E = () => out.push(x + h, y + (h * (level - b)) / (d - b));
      const N = () => out.push(x + (h * (level - e)) / (d - e), y + h);
      const W = () => out.push(x, y + (h * (level - a)) / (e - a));
      const centre = (a + b + d + e) / 4 >= level;
      switch (code) {
        case 1: case 14: W(); S(); break;
        case 2: case 13: S(); E(); break;
        case 3: case 12: W(); E(); break;
        case 4: case 11: E(); N(); break;
        case 6: case 9: S(); N(); break;
        case 7: case 8: W(); N(); break;
        case 5: if (centre) { W(); N(); S(); E(); } else { W(); S(); E(); N(); } break;
        case 10: if (centre) { W(); S(); E(); N(); } else { W(); N(); S(); E(); } break;
      }
    }
  }
  return out;
}
