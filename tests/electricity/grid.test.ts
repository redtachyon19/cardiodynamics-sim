import { describe, expect, it } from 'vitest';
import { buildTissue, cellX, cellY, cellsInShape, locate, makeGrid, textureDiscs } from '../../src/electricity/model/grid.ts';
import { faceD, buildConductance } from '../../src/electricity/model/diffusion.ts';
import { smallConfig } from './helpers.ts';

describe('grid and tissue', () => {
  const cfg = smallConfig();
  const g = makeGrid(cfg);
  it('round-trips cell centres through locate()', () => {
    for (const [i, j] of [[0, 0], [31, 15], [7, 3]])
      expect(locate(g, cellX(g, i), cellY(g, j))).toBe(j * g.nx + i);
    expect(locate(g, -0.01, 1)).toBe(-1);
    expect(locate(g, 12.8, 1)).toBe(-1);
  });
  it('assigns cells by centre', () => {
    const cells = cellsInShape(g, { type: 'rect', x0: 0, y0: 0, x1: 0.8, y1: 0.4 });
    expect(cells).toEqual([0, 1]);
  });
  it('builds mask, coupling and active count', () => {
    const t = buildTissue(smallConfig({ regions: [
      { id: 'o', kind: 'insulator', shape: { type: 'rect', x0: 4, y0: 0, x1: 6, y1: 2 } },
      { id: 's', kind: 'coupling', D: 0.25, shape: { type: 'rect', x0: 8, y0: 0, x1: 10, y1: 2 } },
    ] }), g);
    expect(t.activeCount).toBe(g.n - 25);
    expect(t.D[locate(g, 5, 1)]).toBe(0);
    expect(t.D[locate(g, 9, 1)]).toBe(0.25);
    expect(t.D[locate(g, 1, 1)]).toBe(1);
  });
  it('uses the harmonic face coefficient', () => {
    expect(faceD(1, 1)).toBe(1);
    expect(faceD(1, 0.25)).toBeCloseTo(0.4, 14);
    expect(faceD(0.25, 1)).toBe(faceD(1, 0.25));
    expect(faceD(1, 0)).toBe(0);
    expect(faceD(0, 0)).toBe(0);
  });
  it('gives zero conductance everywhere for D = 0', () => {
    const t = buildTissue(smallConfig({ D: 0 }), g);
    expect(buildConductance(g, t).maxRow).toBe(0);
  });
  it('is reproducible for a fixed seed and differs between seeds', () => {
    const t = { seed: 7, coverage: 0.3, radius: 0.5, kind: 'insulator' as const,
      within: { type: 'rect' as const, x0: 0, y0: 0, x1: 12, y1: 6 } };
    expect(textureDiscs(t)).toEqual(textureDiscs(t));
    expect(textureDiscs(t)).not.toEqual(textureDiscs({ ...t, seed: 8 }));
  });
});
