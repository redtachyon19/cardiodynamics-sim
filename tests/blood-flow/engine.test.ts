import { expect, test } from 'vitest';
import { FlowEngine } from '../../src/blood-flow/model/engine.ts';
import { DEFAULTS, EXPERIMENTS, womersley } from '../../src/blood-flow/model/experiments.ts';
import { Particles } from '../../src/blood-flow/rendering/particles.ts';
import { TOTAL, wall } from '../../src/blood-flow/model/artery.ts';
import { takeFrame } from '../../src/blood-flow/worker/frame.ts';

const GRID = { nx: 130, nr: 12 };
const run = (e: FlowEngine, t: number) => { while (e.time < t - 1e-9) e.advance(); return e.samples.at(-1)!; };

test('a healthy artery is the unit everything is compared with', () => {
  const s = run(new FlowEngine(EXPERIMENTS[0].settings), 2);
  expect(s.pressureDrop).toBeCloseTo(1, 2);
  expect(s.wallForce).toBeCloseTo(1, 2);
  expect(s.topSpeed).toBeCloseTo(2, 1);
  expect(s.reversed).toBe(0);
});

test('a narrowing costs pressure and makes blood run backwards', () => {
  const e = new FlowEngine(DEFAULTS, GRID);
  const s = run(e, 20);
  expect(s.topSpeed).toBeGreaterThan(4);
  expect(s.pressureDrop).toBeGreaterThan(5);
  expect(s.reversed).toBeGreaterThan(5);
  for (let i = 0; i <= GRID.nx; i++) {
    const { solver } = e;
    const h = 1 / GRID.nr;
    let flow = 0;
    for (let j = 1; j < GRID.nr; j++) flow += 2 * h * j * h * solver.R[i] ** 2 * solver.axialSpeed(i, j);
    expect(Math.abs(flow - 1)).toBeLessThan(0.06);
  }
}, 60_000);

test('every corner of the allowed range stays stable', () => {
  for (const reynolds of [100, 300]) for (const length of [2, 6]) {
    const e = new FlowEngine({ ...DEFAULTS, reynolds, length, narrowing: 0.5, pulse: 0.8, beat: 10 }, GRID);
    const s = run(e, 20);
    expect(Math.abs(s.topSpeed)).toBeLessThan(15);
    expect(Math.max(...e.samples.map((x) => x.topSpeed))).toBeLessThan(15);
  }
}, 60_000);

test('particles stay inside the artery and move with the flow', () => {
  const e = new FlowEngine(DEFAULTS);
  const p = new Particles(DEFAULTS);
  p.follow(takeFrame(e));
  const before = Float32Array.from(p.path);
  for (let k = 0; k < 20; k++) { e.advance(); p.follow(takeFrame(e)); }
  let moved = 0;
  for (let k = 0; k < p.count; k++) {
    const a = k * p.trail * 2;
    expect(p.path[a]).toBeGreaterThanOrEqual(0);
    expect(p.path[a]).toBeLessThanOrEqual(TOTAL);
    expect(Math.abs(p.path[a + 1])).toBeLessThanOrEqual(wall(DEFAULTS, p.path[a]).r + 1e-6);
    if (p.path[a] > before[a]) moved++;
  }
  expect(moved / p.count).toBeGreaterThan(0.6);
});

test('settings outside the limits are refused', () => {
  expect(() => new FlowEngine({ ...DEFAULTS, narrowing: 0.8 })).toThrow(/narrowing/);
  expect(() => new FlowEngine({ ...DEFAULTS, reynolds: NaN })).toThrow(/reynolds/);
  expect(womersley({ ...DEFAULTS, reynolds: 200, beat: 20 })).toBeCloseTo(5.605, 2);
});
