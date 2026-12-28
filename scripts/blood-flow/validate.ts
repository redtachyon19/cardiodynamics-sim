import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { EXPERIMENTS, GRID } from '../../src/blood-flow/model/experiments.ts';
import { runSections } from '../lib/parallel.ts';
import { experiment, narrowed, narrowedArtery, pulsingPipe, straightPipe } from './studies.ts';

const withOrder = <T extends Record<string, unknown>>(rows: T[], key: keyof T) =>
  rows.map((r, i) => ({ ...r, order: i ? Math.log2((rows[i - 1][key] as number) / (r[key] as number)) : null }));

const SECTIONS: Record<string, () => unknown> = {
  n1_fine: () => narrowedArtery(1, { nx: 416, nr: 48 }),
  pulsing: () => experiment('pulsing'), severe: () => experiment('severe'),
  n0_fine: () => narrowedArtery(0, { nx: 416, nr: 48 }),
  mild: () => experiment('mild'), healthy: () => experiment('healthy'),
  n0_app: () => narrowedArtery(0, GRID), n1_app: () => narrowedArtery(1, GRID),
  n0_mid: () => narrowedArtery(0, { nx: 208, nr: 24 }), n1_mid: () => narrowedArtery(1, { nx: 208, nr: 24 }),
  n0_coarse: () => narrowedArtery(0, { nx: 104, nr: 12 }), n1_coarse: () => narrowedArtery(1, { nx: 104, nr: 12 }),
  pipe: () => withOrder([8, 16, 32].map((nr) => straightPipe(100, { nx: 52, nr })), 'shearError'),
  pipeApp: () => straightPipe(200, GRID),
  womersley: () => [0, 1].map((k) => withOrder([8, 16, 32].map((nr) => pulsingPipe(k, nr)), 'error')),
  womersleyApp: () => [0, 1].map((k) => pulsingPipe(k, GRID.nr)),
};

if (process.argv[2]) console.log(JSON.stringify(SECTIONS[process.argv[2]]()));
else {
  const r = await runSections(fileURLToPath(import.meta.url), Object.keys(SECTIONS));
  const out = {
    pipe: r.pipe, pipeApp: r.pipeApp, womersley: r.womersley, womersleyApp: r.womersleyApp,
    narrowed: [0, 1].map((k) => ({ reference: narrowed[k], app: r[`n${k}_app`], grids: ['coarse', 'mid', 'fine'].map((g) => r[`n${k}_${g}`]) })),
    experiments: EXPERIMENTS.map((e) => r[e.id]),
  };
  writeFileSync(new URL('../../results/blood-flow/validation.json', import.meta.url), JSON.stringify(out, null, 1) + '\n');
  console.log(JSON.stringify(out, null, 1));
}
