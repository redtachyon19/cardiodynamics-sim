import { expect, test } from 'vitest';
import { energy, stress, tangent, type Mat2 } from '../../src/contraction/model/material.ts';

const F: Mat2 = [0.9, 0.12, -0.07, 1.15];
const f: [number, number] = [Math.cos(0.6), Math.sin(0.6)];
const nudge = (q: number, d: number): Mat2 => F.map((x, i) => (i === q ? x + d : x)) as Mat2;

test('stress is the slope of the energy', () => {
  const P: Mat2 = [0, 0, 0, 0];
  stress(F, 0.7, ...f, P);
  for (let q = 0; q < 4; q++)
    expect(P[q]).toBeCloseTo((energy(nudge(q, 1e-6), 0.7, ...f) - energy(nudge(q, -1e-6), 0.7, ...f)) / 2e-6, 8);
});

test('tangent is the slope of the stress and is symmetric', () => {
  const C = new Float64Array(16);
  tangent(F, 0.7, ...f, C);
  const a: Mat2 = [0, 0, 0, 0], b: Mat2 = [0, 0, 0, 0];
  for (let q = 0; q < 4; q++) {
    stress(nudge(q, 1e-6), 0.7, ...f, a);
    stress(nudge(q, -1e-6), 0.7, ...f, b);
    for (let p = 0; p < 4; p++) {
      expect(C[4 * p + q]).toBeCloseTo((a[p] - b[p]) / 2e-6, 7);
      expect(C[4 * p + q]).toBeCloseTo(C[4 * q + p], 12);
    }
  }
});

test('turning the sheet costs no energy', () => {
  const [c, s] = [Math.cos(0.8), Math.sin(0.8)];
  const turned: Mat2 = [c * F[0] - s * F[2], c * F[1] - s * F[3], s * F[0] + c * F[2], s * F[1] + c * F[3]];
  expect(energy(turned, 0.7, ...f)).toBeCloseTo(energy(F, 0.7, ...f), 12);
  expect(energy([1, 0, 0, 1], 0, 1, 0)).toBe(0);
});
