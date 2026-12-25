import { describe, expect, it } from 'vitest';
import { lightness, lut, type ColorMapName, type RGB } from '../../src/visualization/colorMaps.ts';
import { contourSegments } from '../../src/visualization/contours.ts';
import { layoutFor } from '../../src/visualization/fieldRenderer.ts';

describe('colour maps', () => {
  it.each(['mako', 'viridis', 'cividis', 'magma', 'rocket'] as ColorMapName[])('%s gets lighter monotonically', (name) => {
    const t = lut(name);
    const L = Array.from({ length: 256 }, (_, i) => lightness([t[4 * i], t[4 * i + 1], t[4 * i + 2]] as RGB));
    // 8-bit rounding can cost a fraction of a unit between neighbours.
    for (let i = 8; i < 256; i++) expect(L[i]).toBeGreaterThan(L[i - 8]);
    expect(L[255] - L[0]).toBeGreaterThan(60);
  });
});

describe('contours', () => {
  const g = { nx: 12, ny: 10, h: 0.5, n: 120 };
  const ramp = Float64Array.from({ length: 120 }, (_, c) => ((c % 12) + 0.5) * 0.5);
  it('places an iso-line of a linear field exactly', () => {
    const s = contourSegments(g, ramp, 2.6);
    expect(s).toHaveLength(9 * 4);
    s.forEach((q, i) => { if (i % 2 === 0) expect(q).toBeCloseTo(2.6, 12); });
  });
  it('skips missing data and non-tissue', () => {
    expect(contourSegments(g, ramp, 2.6, new Uint8Array(120))).toEqual([]);
    expect(contourSegments(g, ramp.map((x) => (x > 2.6 ? NaN : x)), 2.6)).toEqual([]);
  });
});

describe('layout', () => {
  it('maps model and pixel coordinates both ways with equal axes and y up', () => {
    const L = layoutFor(800, 600, { Lx: 51.2, Ly: 25.6 });
    const [px, py] = L.toPx(12.3, 4.5);
    const [x, y] = L.toModel(px, py);
    expect(x).toBeCloseTo(12.3, 10);
    expect(y).toBeCloseTo(4.5, 10);
    expect(L.w / L.h).toBeCloseTo(2, 10);
    expect(L.toPx(0, 1)[1]).toBeLessThan(L.toPx(0, 0)[1]);
  });
});
