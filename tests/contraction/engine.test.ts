import { expect, test } from 'vitest';
import { ContractionEngine, swing } from '../../src/contraction/model/engine.ts';
import { DEFAULTS } from '../../src/contraction/model/experiments.ts';
import { lagError } from '../../scripts/contraction/studies.ts';

test('the pull follows the signal with second-order accuracy', () => {
  expect(Math.log2(lagError(0.5) / lagError(0.25))).toBeCloseTo(2, 1);
});

test('without strength the signal passes and nothing moves', () => {
  const e = new ContractionEngine({ ...DEFAULTS, strength: 0 });
  while (e.time < 5) e.advance();
  expect(e.samples.at(-1)!.excited).toBeGreaterThan(0.05);
  expect(e.samples.at(-1)!.shortening).toBeCloseTo(0, 12);
});

test('exciting everything at once squeezes, then relaxes', () => {
  const e = new ContractionEngine({ ...DEFAULTS, experiment: 'together' });
  expect(swing(e.samples)).toBeNull();
  while (e.time < 60) e.advance();
  expect(Math.max(...e.samples.map((s) => s.shortening))).toBeGreaterThan(0.15);
  expect(e.samples.at(-1)!.shortening).toBeLessThan(0.005);
  expect(swing(e.samples)).toBeGreaterThan(0.15);
}, 60_000);

test('the shape is the exact answer when the pull is even', () => {
  const e = new ContractionEngine({ ...DEFAULTS, experiment: 'together', fibreAngle: 30 });
  while (e.time < 15) e.advance();
  const s = e.samples.at(-1)!;
  expect(1 - s.shortening).toBeCloseTo((1 + s.tension) ** (-1 / 3), 6);
  expect(1 + s.thickening).toBeCloseTo((1 - s.shortening) ** -0.5, 6);
}, 60_000);

test('settings outside the limits are refused', () => {
  expect(() => new ContractionEngine({ ...DEFAULTS, strength: 2 })).toThrow(/strength/);
  expect(() => new ContractionEngine({ ...DEFAULTS, lag: NaN })).toThrow(/lag/);
});
