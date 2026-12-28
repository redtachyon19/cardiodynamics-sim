import { readFileSync } from 'node:fs';
import { TOTAL } from '../../src/blood-flow/model/artery.ts';
import { FlowEngine, type Sample } from '../../src/blood-flow/model/engine.ts';
import { EXPERIMENTS, type ExperimentId } from '../../src/blood-flow/model/experiments.ts';
import { axisPressure } from '../../src/blood-flow/model/measure.ts';
import { FlowSolver, type FlowGrid } from '../../src/blood-flow/model/solver.ts';

const load = (n: string) => JSON.parse(readFileSync(new URL(`../../tests/blood-flow/fixtures/${n}.json`, import.meta.url), 'utf8'));
export interface NarrowCase { reynolds: number; narrowing: number; length: number; stations: number[]; speed: number[]; shear: number[]; pressureDrop: number; meshChange: Record<string, number> }
export const narrowed: NarrowCase[] = load('narrowed_artery');
export const pulsing: { amplitude: number; radii: number[]; phases: number[]; cases: { womersley: number; speed: number[][] }[] } = load('pulsing_pipe');

export function runSteady(s: FlowSolver, tolerance = 1e-7): void {
  let previous = Float64Array.from(s.psi);
  for (;;) {
    const until = s.time + 1;
    while (s.time < until) s.step();
    let change = 0;
    for (let c = 0; c < previous.length; c++) change = Math.max(change, Math.abs(previous[c] - s.psi[c]));
    if (change < tolerance) return;
    if (s.time > 200) throw new Error('No steady state.');
    previous = Float64Array.from(s.psi);
  }
}

export function straightPipe(reynolds: number, grid: FlowGrid) {
  const s = new FlowSolver({ narrowing: 0, length: 4 }, reynolds, () => 1, grid);
  runSteady(s);
  let error = 0;
  for (let j = 0; j <= s.nr; j++) error = Math.max(error, Math.abs(s.axialSpeed(s.nx >> 1, j) - 2 * (1 - (j / s.nr) ** 2)));
  const drop = -axisPressure(s)[s.nx], exact = 8 * s.nu * TOTAL;
  return { reynolds, nr: grid.nr, speedError: error, shearError: Math.abs(s.wallShear(s.nx >> 1) / (4 * s.nu) - 1), dropError: Math.abs(drop / exact - 1) };
}

export function pulsingPipe(k: number, nr: number) {
  const { womersley, speed } = pulsing.cases[k];
  const nu = 0.01, w = womersley ** 2 * nu;
  const s = new FlowSolver({ narrowing: 0, length: 4 }, 2 / nu, (t) => 1 + pulsing.amplitude * Math.sin(w * t), { nx: 20, nr }, 1.6);
  const period = (2 * Math.PI) / w, cycles = Math.ceil(80 / period);
  let error = 0;
  pulsing.phases.forEach((phase, q) => {
    const target = cycles * period + phase / w;
    let last: number[] = [], lastTime = 0;
    const read = () => pulsing.radii.map((r) => s.axialSpeed(10, Math.round(r * nr)));
    while (s.time < target) { if (target - s.time < 2 * s.dt) { last = read(); lastTime = s.time; } s.step(); }
    const f = (target - lastTime) / (s.time - lastTime);
    read().forEach((x, r) => { error = Math.max(error, Math.abs(last[r] + f * (x - last[r]) - speed[q][r])); });
  });
  return { womersley, nr, error };
}

export function narrowedArtery(k: number, grid: FlowGrid) {
  const c = narrowed[k];
  const s = new FlowSolver(c, c.reynolds, () => 1, grid);
  runSteady(s);
  const i = (x: number) => Math.round(x / s.dx);
  const p = axisPressure(s);
  const worst = (a: number[], b: number[]) => Math.max(...a.map((x, q) => Math.abs(x - b[q])));
  return {
    reynolds: c.reynolds, narrowing: c.narrowing, nx: grid.nx, nr: grid.nr,
    speedError: worst(c.stations.map((x) => s.axialSpeed(i(x), 0)), c.speed) / Math.max(...c.speed),
    shearError: worst(c.stations.map((x) => s.wallShear(i(x))), c.shear) / Math.max(...c.shear),
    dropError: Math.abs((p[i(2)] - p[i(16)]) / c.pressureDrop - 1),
    speed: c.stations.map((x) => s.axialSpeed(i(x), 0)), shear: c.stations.map((x) => s.wallShear(i(x))),
  };
}

export function experiment(id: ExperimentId) {
  const { settings } = EXPERIMENTS.find((e) => e.id === id)!;
  const e = new FlowEngine(settings);
  const end = settings.pulse > 0 ? 60 : 50;
  while (e.time < end - 1e-9) e.advance();
  const beat = e.samples.filter((s) => s.time > end - settings.beat);
  const range = (f: (s: Sample) => number) => [Math.min(...beat.map(f)), Math.max(...beat.map(f))];
  return { experiment: id, topSpeed: range((s) => s.topSpeed), pressureDrop: range((s) => s.pressureDrop), wallForce: range((s) => s.wallForce), reversed: range((s) => s.reversed) };
}
