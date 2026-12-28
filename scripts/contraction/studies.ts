import { readFileSync } from 'node:fs';
import { advanceTension, ContractionEngine, swing } from '../../src/contraction/model/engine.ts';
import { DEFAULTS, type ExperimentId } from '../../src/contraction/model/experiments.ts';
import { Sheet, type Support } from '../../src/contraction/model/sheet.ts';

export interface Reference { points: [number, number, number, number][]; meshChange: number }

export const reference: Record<'free' | 'left', Reference> = JSON.parse(
  readFileSync(new URL('../../tests/contraction/fixtures/sheet_reference.json', import.meta.url), 'utf8'));

export function uniformPull(tension: number, angle: number) {
  const s = new Sheet(8, 1, 'free', angle);
  s.tension.fill(tension);
  s.solve(1e-11);
  const stretch = s.fibreStretch();
  const exact = (1 + tension) ** (-1 / 3);
  return { tension, angle, stretch: stretch[0], exact, error: Math.max(...stretch.map((x) => Math.abs(x - exact))), areaError: Math.abs(s.area() - Math.sqrt(exact)) };
}

export function heldPull(tension: number) {
  const s = new Sheet(8, 1, 'ends', 0);
  s.tension.fill(tension);
  s.solve(1e-11);
  return { tension, pull: s.pullOnLeftEdge(), error: Math.abs(s.pullOnLeftEdge() - tension) };
}

export function againstReference(support: Support & keyof typeof reference, n: number): number {
  const s = new Sheet(n, 1, support, 30);
  for (let e = 0; e < n * n; e++) {
    const x = ((e % n) + 0.5) / n, y = (Math.floor(e / n) + 0.5) / n;
    s.tension[e] = 0.9 * Math.exp(-((x - 0.35) ** 2 + (y - 0.6) ** 2) / 0.08);
  }
  s.solve(1e-11);
  return Math.max(...reference[support].points.flatMap(([x, y, ux, uy]) => {
    const k = 2 * s.node(Math.round(x * n), Math.round(y * n));
    return [Math.abs(s.x[k] - x - ux), Math.abs(s.x[k + 1] - y - uy)];
  }));
}

export function lagError(dt: number): number {
  const lag = 5, w = 0.2, T = new Float64Array(1);
  let worst = 0;
  for (let k = 0; k * dt < 60 - 1e-9; k++) {
    advanceTension(T, [0.5 * (Math.sin(w * k * dt) + Math.sin(w * (k + 1) * dt))], 1, lag, dt);
    const t = (k + 1) * dt, a = w * lag;
    worst = Math.max(worst, Math.abs(T[0] - (Math.sin(w * t) - a * Math.cos(w * t) + a * Math.exp(-t / lag)) / (1 + a * a)));
  }
  return worst;
}

export function peakShortening(elements: number): number {
  const e = new ContractionEngine(DEFAULTS, elements);
  let peak = 0;
  while (e.time < 60) peak = Math.max(peak, e.advance().shortening);
  return peak;
}

export function squeeze(experiment: ExperimentId) {
  const e = new ContractionEngine({ ...DEFAULTS, experiment });
  while (e.time < 300) e.advance();
  const last = e.samples.filter((s) => s.time >= 240);
  return {
    experiment, swing: swing(e.samples)!, least: Math.min(...last.map((s) => s.shortening)), most: Math.max(...last.map((s) => s.shortening)),
    tension: last.reduce((a, s) => a + s.tension, 0) / last.length,
  };
}
