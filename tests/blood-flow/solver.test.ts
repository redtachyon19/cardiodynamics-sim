import { expect, test } from 'vitest';
import { BandedSolver } from '../../src/blood-flow/model/banded.ts';
import { THROAT, wall } from '../../src/blood-flow/model/artery.ts';
import { narrowedArtery, pulsingPipe, straightPipe } from '../../scripts/blood-flow/studies.ts';

test('the banded solver inverts a system without symmetry', () => {
  const n = 30, half = 4;
  const s = new BandedSolver(n, half);
  const x = Float64Array.from({ length: n }, (_, i) => Math.sin(i + 1)), b = new Float64Array(n);
  for (let i = 0; i < n; i++) for (let j = Math.max(0, i - half); j <= Math.min(n - 1, i + half); j++) {
    const v = i === j ? 12 : Math.cos(3 * i + 7 * j);
    s.add(i, j, v);
    b[i] += v * x[j];
  }
  s.factor();
  s.solve(b);
  b.forEach((v, i) => expect(v).toBeCloseTo(x[i], 12));
  expect(() => s.add(0, half + 1, 1)).toThrow(/band/);
});

test('wall slope and curvature match its shape', () => {
  const shape = { narrowing: 0.4, length: 3 }, h = 1e-4;
  expect(wall(shape, THROAT).r).toBeCloseTo(0.6, 12);
  for (const x of [4.8, 5.3, 6.4]) {
    const [a, b, c] = [x - h, x, x + h].map((q) => wall(shape, q));
    expect(b.slope).toBeCloseTo((c.r - a.r) / (2 * h), 6);
    expect(b.curve).toBeCloseTo((c.slope - a.slope) / (2 * h), 6);
  }
});

test('a straight pipe gives the exact parabolic flow', () => {
  const [coarse, fine] = [8, 16].map((nr) => straightPipe(100, { nx: 52, nr }));
  expect(fine.shearError).toBeLessThan(0.003);
  expect(fine.dropError).toBeLessThan(0.003);
  expect(Math.log2(coarse.shearError / fine.shearError)).toBeGreaterThan(1.8);
}, 60_000);

test('pulsing flow matches the exact Womersley solution', () => {
  const [coarse, fine] = [8, 16].map((nr) => pulsingPipe(1, nr));
  expect(fine.error).toBeLessThan(0.02);
  expect(Math.log2(coarse.error / fine.error)).toBeGreaterThan(1.7);
}, 60_000);

test('a narrowed artery matches the separate finite element solver', () => {
  const r = narrowedArtery(0, { nx: 208, nr: 24 });
  expect(r.speedError).toBeLessThan(0.01);
  expect(r.dropError).toBeLessThan(0.01);
  expect(r.shearError).toBeLessThan(0.04);
}, 60_000);
