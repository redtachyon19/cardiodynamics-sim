/**
 * Runs the numerical studies and writes examples/results/validation.json.
 * With a section name as argument it runs only that section and prints JSON.
 */
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { SimulationEngine } from '../src/simulation/engine.ts';
import { presetById } from '../src/simulation/presets/index.ts';
import { SOLVER_VERSION } from '../src/simulation/types.ts';
import { buildTissue, makeGrid } from '../src/simulation/grid.ts';
import { applyDiffusion, buildConductance } from '../src/simulation/diffusion.ts';
import { mulberry32 } from '../src/simulation/rng.ts';
import { detectActionPotentials } from '../src/analysis/activation.ts';
import { leadSignal, leadSignalEdgeForm, leadWeights } from '../src/analysis/lead.ts';
import { diffuse, smallConfig, stripConfig, sum } from '../tests/helpers.ts';
import { cellReferenceError, heatEquationError, planarRun, separation, tissueReferenceError } from './lib/studies.ts';
import { runSections } from './lib/parallel.ts';

const orders = (rows: Record<string, number>[], key: string) =>
  rows.map((r, i) => (i ? Math.log2(rows[i - 1][key] / r[key]) : null));
const withOrder = <T extends object>(rows: T[], key: string) =>
  rows.map((r, i) => ({ ...r, order: orders(rows as Record<string, number>[], key)[i] }));

/** Mean activation period at probe A after transients, for a reentry preset at a given grid. */
function reentry(id: string, n: number) {
  const c = presetById(id);
  const e = new SimulationEngine({ ...c, grid: { nx: n, ny: n } });
  e.runTo(200);
  const t = detectActionPotentials(e.traces.column(0), e.traces.column(3), 0.5).map((a) => a.tActivation).filter((x) => x > 100);
  return { n, h: e.grid.h, dt: e.dt, activationsAfter100: t.length, meanPeriod: (t.at(-1)! - t[0]) / (t.length - 1), stillExcited: e.excitedFraction() };
}

/** Does an S2 at this time lead to reentry? Coarser grid, h = 0.4. */
function s2Outcome(start: number) {
  const c = presetById('spiral');
  const e = new SimulationEngine({ ...c, grid: { nx: 192, ny: 192 }, stimuli: [c.stimuli[0], { ...c.stimuli[1], start }] });
  e.runTo(start + 90);
  return { s2: start, excitedFraction90Later: e.excitedFraction(), reentry: e.excitedFraction() > 0.05 };
}

const sections: Record<string, () => unknown> = {
  basics() {
    const rest = new SimulationEngine(smallConfig({ stimuli: [] }));
    rest.runTo(200);
    const cfg = smallConfig({ regions: [
      { id: 's', kind: 'coupling', D: 0.2, shape: { type: 'rect', x0: 2, y0: 0, x1: 5, y1: 4 } },
      { id: 'o', kind: 'insulator', shape: { type: 'ellipse', cx: 8, cy: 3, rx: 1.6, ry: 1.6 } },
    ] });
    const g = makeGrid(cfg), tissue = buildTissue(cfg, g), cond = buildConductance(g, tissue);
    const r = mulberry32(3);
    const u0 = Float64Array.from(tissue.mask, (m) => m * r());
    const after = diffuse(g, cond, u0, 0.02, 10000);
    const e = new SimulationEngine({ ...cfg, probes: [] });
    e.runTo(4);
    const w = leadWeights(g, tissue.mask, cfg.lead), L = new Float64Array(g.n);
    applyDiffusion(g, cond, e.u, L);
    const [cells, edges] = [leadSignal(g, w, L), leadSignalEdgeForm(g, cond, w, e.u)];
    return {
      restMaxDrift: Math.max(...rest.u.map(Math.abs), ...rest.v.map(Math.abs)), restSteps: rest.stepCount,
      conservationRelativeError: Math.abs(sum(after) - sum(u0)) / sum(u0), conservationSteps: 10000,
      leadValue: cells, leadEdgeFormDifference: Math.abs(cells - edges),
    };
  },
  heat: () => withOrder([16, 32, 64, 128].map(heatEquationError), 'l2'),
  cell: () => withOrder([0.01, 0.005, 0.0025, 0.00125].map(cellReferenceError), 'u'),
  tissue: () => withOrder([0.01, 0.005, 0.0025, 0.00125].map(tissueReferenceError), 'u'),
  planarGrid: () => [0.4, 0.2, 0.1].map((h) => planarRun(h, 0.00125)),
  planarDt: () => [0.01, 0.005, 0.0025, 0.00125].map((dt) => planarRun(0.2, dt)),
  /** The (h, dt) pairs used by the presets; 51.2 / 170 stands in for h = 0.3. */
  planarPresets: () => [[0.4, 0.01], [51.2 / 170, 0.01], [51.2 / 192, 0.01], [0.2, 0.005]].map(([h, dt]) => planarRun(h, dt)),
  pacing: () => [27, 28, 29, 30, 32, 40, 50, 60].map((period) => {
    const e = new SimulationEngine(stripConfig(0.4, 0.01, {
      stimuli: [{ ...stripConfig(0.4, 0.01).stimuli[0], period, count: 8 }], time: { maxDt: 0.01, sampleInterval: 0.1, tEnd: 600 },
    }));
    e.runTo(period * 8 + 60);
    const ap = (k: number) => detectActionPotentials(e.traces.column(0), e.traces.column(k), 0.5);
    const A = ap(3), B = ap(5);
    return {
      period, pulses: 8, activationsA: A.length, activationsB: B.length, apdFirst: A[0].apd90, apdLast: A.at(-1)!.apd90,
      cvFirst: separation(e) / (B[0].tActivation - A[0].tActivation), cvLast: separation(e) / (B.at(-1)!.tActivation - A.at(-1)!.tActivation),
    };
  }),
  spiral192: () => reentry('spiral', 192),
  spiral256: () => reentry('spiral', 256),
  spiral384: () => reentry('spiral', 384),
  window1: () => [28, 32, 36, 40].map(s2Outcome),
  window2: () => [44, 48].map(s2Outcome),
  window3: () => [50, 52, 56].map(s2Outcome),
};

const name = process.argv[2];
if (name) {
  console.log(JSON.stringify(sections[name]()));
} else {
  const root = fileURLToPath(new URL('..', import.meta.url));
  // Longest first so that the four processes finish together.
  const order = ['spiral384', 'spiral256', 'window3', 'window2', 'window1', 'spiral192', ...Object.keys(sections).filter((k) => !/spiral|window/.test(k))];
  const { window1, window2, window3, ...rest } = await runSections(fileURLToPath(import.meta.url), order);
  const res = { ...rest, window: [window1, window2, window3].flat() };
  writeFileSync(`${root}examples/results/validation.json`, JSON.stringify({ solverVersion: SOLVER_VERSION, ...res }, null, 1) + '\n');
}
