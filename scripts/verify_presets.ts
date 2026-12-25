/**
 * Runs every preset over its full observation window, checks the behaviour its
 * description claims, and writes examples/results/presets.json, the preset
 * thumbnails and the frame strips used in the documentation.
 */
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { SimulationEngine } from '../src/simulation/engine.ts';
import { PRESETS, presetById } from '../src/simulation/presets/index.ts';
import { detectActionPotentials } from '../src/analysis/activation.ts';
import { uniformBetween } from '../src/analysis/metrics.ts';
import { findSingularities } from '../src/analysis/phase.ts';
import { locate } from '../src/simulation/grid.ts';
import { SOLVER_VERSION } from '../src/simulation/types.ts';
import { montage, rasterField, writePng, type Raster } from './lib/png.ts';
import { separation } from './lib/studies.ts';
import { runSections } from './lib/parallel.ts';

const root = fileURLToPath(new URL('..', import.meta.url));
/** Thumbnail time, then the frames of the documentation strip. */
const FRAMES: Record<string, number[]> = {
  planar: [16, 8, 16, 28, 40], paced: [66, 16, 40, 66, 86], premature: [31, 16, 28.5, 32, 44], obstacle: [22, 14, 20, 24, 30],
  'slow-region': [21, 14, 19, 24, 30], spiral: [206, 46, 54, 80, 206], pinned: [180, 46, 54, 80, 180], texture: [21, 12, 18, 24, 34],
};
const r2 = (x: number | null) => (x === null ? null : +x.toFixed(3));

function verify(id: string) {
  const c = presetById(id);
  const e = new SimulationEngine(c);
  const reentrant = id === 'spiral' || id === 'pinned';
  const [thumb, ...strip] = FRAMES[id];
  const images = new Map<number, Raster>();
  const lastStim = Math.max(...c.stimuli.map((s) => s.start + ((s.count ?? 1) - 1) * (s.period ?? 0) + s.duration));

  // Twelve points on a circle around the obstacle, or around the mean tip position of the free spiral.
  const centre = id === 'pinned' ? [38.4, 38.4] : [37, 43];
  const radius = id === 'pinned' ? 10 : 20;
  const ring = Array.from({ length: 12 }, (_, q) => locate(e.grid, centre[0] + radius * Math.cos((q * Math.PI) / 6), centre[1] + radius * Math.sin((q * Math.PI) / 6)));
  const ringTimes: number[][] = ring.map(() => []);
  let before = ring.map((k) => e.u[k]);
  let minExcited = 1, tipSamples = 0, withTip = 0;
  let tipX = 0, tipY = 0;
  const S = c.time.sampleInterval;
  for (let k = 1; k * S <= c.time.tEnd + 1e-9; k++) {
    e.runTo(k * S);
    const t = +(k * S).toFixed(6);
    if ([thumb, ...strip].includes(t)) images.set(t, rasterField(e, 320));
    if (!reentrant || t <= lastStim) { before = ring.map((q) => e.u[q]); continue; }
    ring.forEach((q, i) => { if (before[i] < 0.5 && e.u[q] >= 0.5) ringTimes[i].push(t); before[i] = e.u[q]; });
    if (k % 10 === 0) {
      minExcited = Math.min(minExcited, e.excitedFraction());
      const tips = findSingularities(e.grid, e.tissue.mask, e.u, e.v);
      tipSamples++;
      if (tips.length === 1) { withTip++; tipX += tips[0].x; tipY += tips[0].y; }
    }
  }
  writePng(`${root}public/thumbs/${id}.png`, rasterField2(images.get(thumb)!));
  writePng(`${root}docs/images/${id}-frames.png`, montage(strip.map((t) => images.get(t)!)));

  const probes = c.probes.map((p, i) => {
    const aps = detectActionPotentials(e.traces.column(0), e.traces.column(3 + 2 * i), 0.5);
    return { id: p.id, activations: aps.map((a) => r2(a.tActivation)), modelAPD90: aps.map((a) => r2(a.apd90)) };
  });
  const [A, B] = probes.map((p) => p.activations);
  const n = c.stimuli[0].count ?? 1;
  const planarSpeed = uniformBetween(e.grid, e.tissue.D, c.probes[0], c.probes[1]) ? r2(separation(e) / (B[0]! - A[0]!)) : null;

  let observed: string, ok: boolean;
  const extra: Record<string, unknown> = {};
  if (reentrant) {
    // Rotation: in the last complete cycle, activation passes the 12 ring points in angular order.
    const last = Math.min(...ringTimes.map((q) => q.length));
    const period = last > 1 ? ringTimes.map((q) => (q.at(-1)! - q.at(-4 < -last ? -last : -4)!) / Math.min(3, last - 1)).reduce((a, b) => a + b) / 12 : NaN;
    const phase = ringTimes.map((q) => (q.at(-1)! % period) / period);
    let turn = 0;
    phase.forEach((p, i) => { let d = phase[(i + 1) % 12] - p; d -= Math.round(d); turn += d; });
    Object.assign(extra, {
      observationWindow: [lastStim, c.time.tEnd], activationsPerRingPoint: ringTimes.map((q) => q.length), meanPeriodLastCycles: r2(period),
      windingAroundRing: Math.round(turn), minimumExcitedFraction: r2(minExcited),
      fractionOfSamplesWithOneSingularity: r2(withTip / tipSamples), meanTip: withTip ? [r2(tipX / withTip), r2(tipY / withTip)] : null,
    });
    ok = last >= 5 && Math.abs(Math.round(turn)) === 1 && minExcited > 0.05;
    observed = `Sustained for ${c.time.tEnd - lastStim} time units after the last stimulus: every point on a surrounding circle activated at least ${last} times, in angular order, with period ${period.toFixed(1)}.`;
  } else if (id === 'premature') {
    ok = A.length === 1 && B.length === 1;
    observed = `Second pulse blocked: ${A.length} activation at A and ${B.length} at B for 2 pulses.`;
  } else {
    const all = A.length === n && B.length === n && A[0]! < B[0]!;
    ok = all && e.excitedFraction() === 0;
    observed = `${n === 1 ? 'One wave' : `${n} of ${n} pulses`} reached A then B (first delay ${(B[0]! - A[0]!).toFixed(2)}); ${(100 * e.activatedFraction()).toFixed(1)}% of tissue activated; at rest again at t = ${c.time.tEnd}.`;
  }
  return {
    id, name: c.name, verified: ok, observed, dt: e.dt, grid: `${e.grid.nx} x ${e.grid.ny}`, tEnd: c.time.tEnd,
    activatedFraction: r2(e.activatedFraction()), ...(reentrant ? {} : { planarEstimateAB: planarSpeed }), probes, ...extra,
  };
}

/** Halve a 320 px frame for the picker. */
function rasterField2(f: Raster): Raster {
  const w = f.w / 2, h = f.h / 2, rgb = new Uint8Array(w * h * 3);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) for (let c = 0; c < 3; c++) {
    const at = (a: number, b: number) => f.rgb[((2 * y + b) * f.w + 2 * x + a) * 3 + c];
    rgb[(y * w + x) * 3 + c] = (at(0, 0) + at(1, 0) + at(0, 1) + at(1, 1)) / 4;
  }
  return { w, h, rgb };
}

if (process.argv[2]) {
  console.log(JSON.stringify(verify(process.argv[2])));
} else {
  const res = Object.values(await runSections(fileURLToPath(import.meta.url), PRESETS.map((p) => p.id).sort((a) => (a === 'spiral' || a === 'pinned' ? -1 : 1)))) as ReturnType<typeof verify>[];
  res.sort((a, b) => PRESETS.findIndex((p) => p.id === a.id) - PRESETS.findIndex((p) => p.id === b.id));
  writeFileSync(`${root}examples/results/presets.json`, JSON.stringify({ solverVersion: SOLVER_VERSION, presets: res }, null, 1) + '\n');
  for (const r of res) console.log(r.verified ? 'ok  ' : 'FAIL', r.id, '-', r.observed);
  if (res.some((r) => !r.verified)) process.exitCode = 1;
}
