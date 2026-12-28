import { describe, expect, test } from 'vitest';
import { Sheet } from '../../src/contraction/model/sheet.ts';
import { againstReference, heldPull, uniformPull } from '../../scripts/contraction/studies.ts';

test('a relaxed sheet stays exactly at rest', () => {
  const s = new Sheet(8, 1, 'free', 20);
  expect(s.solve().iterations).toBe(0);
  expect(s.x).toEqual(s.rest);
});

test.each([[0.25, 0], [0.8, 30], [1.5, -75], [1.5, 90]])('an even pull of %f at %f degrees gives the exact shortening', (T, angle) => {
  const r = uniformPull(T, angle);
  expect(r.error).toBeLessThan(1e-10);
  expect(r.areaError).toBeLessThan(1e-10);
});

test('a sheet held at both ends pulls with exactly its tension', () => {
  expect(heldPull(0.9).error).toBeLessThan(1e-12);
});

describe('against the independent Python solver', () => {
  test.each([['free', 1.75], ['left', 1.5]] as const)('%s sheet converges', (support, order) => {
    const coarse = againstReference(support, 8), fine = againstReference(support, 16);
    expect(fine).toBeLessThan(6e-4);
    expect(Math.log2(coarse / fine)).toBeGreaterThan(order);
  });
});

test('energy never rises above the starting shape', () => {
  const s = new Sheet(8, 1, 'left', 45);
  s.tension.forEach((_, e) => { s.tension[e] = 1.5 * Math.abs(Math.sin(3 * e)); });
  const before = s.totalEnergy(s.rest);
  expect(s.solve().converged).toBe(true);
  expect(s.totalEnergy()).toBeLessThan(before);
});

test('recentring moves the sheet without changing its shape', () => {
  const s = new Sheet(8, 1, 'free', 40);
  s.tension.forEach((_, e) => { s.tension[e] = e % 8 < 4 ? 1.2 : 0; });
  s.solve(1e-10);
  const energy = s.totalEnergy(), area = s.area();
  s.recentre();
  expect(s.totalEnergy()).toBeCloseTo(energy, 12);
  expect(s.area()).toBeCloseTo(area, 12);
  expect(s.solve(1e-9).iterations).toBe(0);
  const mean = (k: number) => s.x.reduce((a, x, i) => a + (i % 2 === k ? x : 0), 0) / s.nodes;
  expect(mean(0)).toBeCloseTo(0.5, 12);
  expect(mean(1)).toBeCloseTo(0.5, 12);
});
