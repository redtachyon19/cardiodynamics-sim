/** Solver throughput without rendering. Run on an otherwise idle machine. */
import { writeFileSync } from 'node:fs';
import { cpus } from 'node:os';
import { fileURLToPath } from 'node:url';
import { SimulationEngine } from '../src/simulation/engine.ts';
import { presetById } from '../src/simulation/presets/index.ts';

const rows = [128, 192, 256, 384, 512].map((n) => {
  const c = presetById('planar');
  const e = new SimulationEngine({ ...c, grid: { nx: n, ny: n } });
  e.step(100); // warm-up
  const rates: number[] = [];
  for (let r = 0; r < 5; r++) {
    const t0 = performance.now();
    let s = 0;
    while (performance.now() - t0 < 500) { e.step(10); s += 10; }
    rates.push((s * 1000) / (performance.now() - t0));
  }
  const stepsPerSecond = rates.sort((a, b) => a - b)[2];
  return { n, dt: e.dt, stepsPerSecond, modelTimePerSecond: stepsPerSecond * e.dt, nsPerCellStep: 1e9 / (stepsPerSecond * n * n) };
});
const out = { cpu: cpus()[0].model, node: process.version, threads: 1, rows };
writeFileSync(fileURLToPath(new URL('../examples/results/benchmark.json', import.meta.url)), JSON.stringify(out, null, 1) + '\n');
console.table(rows);
