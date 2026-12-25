/** Configuration validation. Returns readable problems rather than repairing input. */
import {
  CONFIG_SCHEMA, CONFIG_SCHEMA_VERSION, type ExperimentConfig, type Shape,
} from './types.ts';
import { buildTissue, locate, makeGrid } from './grid.ts';

/**
 * Accepted ranges. tests/numerical/stability.test.ts runs every corner of the
 * (k, a, epsilon0, mu1, mu2) box at the largest timestep and stimulus.
 *
 * The box is limited by the equations, not only by the timestep: if u is held
 * above 1 + a long enough for v to fall below -epsilon0 (u + mu2) / mu1, the
 * recovery factor changes sign and v diverges in the exact ODE as well. Short,
 * moderate stimuli and mu1/epsilon0 ratios inside this box stay clear of that.
 */
export const LIMITS = {
  k: [4, 12], a: [0.05, 0.25], epsilon0: [0.002, 0.05], mu1: [0.05, 0.4], mu2: [0.1, 1],
  D: [0, 4], n: [8, 512], L: [1, 400], amplitude: [0, 3], duration: [0.01, 2], maxDt: [1e-5, 0.02],
  electrodeZ: [0.5, 200],
} as const;

export class ConfigError extends Error {
  problems: string[];
  constructor(problems: string[]) {
    super(problems.join(' '));
    this.name = 'ConfigError';
    this.problems = problems;
  }
}

const isNum = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x);

export function findProblems(input: unknown): string[] {
  const out: string[] = [];
  const c = input as ExperimentConfig;
  const range = (name: string, x: unknown, [lo, hi]: readonly [number, number]) => {
    if (!isNum(x)) out.push(`${name} must be a finite number.`);
    else if (x < lo || x > hi) out.push(`${name} = ${x} is outside the tested range ${lo} to ${hi}.`);
  };
  const positive = (name: string, x: unknown) => {
    if (!isNum(x) || x <= 0) out.push(`${name} must be a positive number.`);
  };
  const shape = (name: string, s: Shape | undefined) => {
    if (s?.type === 'rect') {
      if (![s.x0, s.y0, s.x1, s.y1].every(isNum)) out.push(`${name} has a non-numeric corner.`);
      else if (s.x1 <= s.x0 || s.y1 <= s.y0) out.push(`${name} has zero or negative size.`);
    } else if (s?.type === 'ellipse') {
      if (![s.cx, s.cy, s.rx, s.ry].every(isNum)) out.push(`${name} has a non-numeric value.`);
      else if (s.rx <= 0 || s.ry <= 0) out.push(`${name} must have positive radii.`);
    } else out.push(`${name} has an unknown shape.`);
  };
  const kind = (name: string, k: unknown, D: unknown) => {
    if (k !== 'insulator' && k !== 'coupling') out.push(`${name} has an unknown kind.`);
    if (k === 'coupling' && (!isNum(D) || D <= 0 || D > LIMITS.D[1]))
      out.push(`${name} needs a positive coupling D up to ${LIMITS.D[1]}; use kind "insulator" for D = 0.`);
  };

  if (typeof c !== 'object' || c === null) return ['The configuration is not an object.'];
  if (c.schema !== CONFIG_SCHEMA) out.push(`schema must be "${CONFIG_SCHEMA}".`);
  if (c.schemaVersion !== CONFIG_SCHEMA_VERSION) out.push(`schemaVersion must be ${CONFIG_SCHEMA_VERSION}.`);
  for (const key of ['model', 'domain', 'grid', 'time', 'lead', 'analysis'] as const)
    if (typeof c[key] !== 'object' || c[key] === null) out.push(`${key} is missing.`);
  for (const key of ['regions', 'stimuli', 'probes'] as const)
    if (!Array.isArray(c[key])) out.push(`${key} must be a list.`);
  if (typeof c.id !== 'string' || typeof c.name !== 'string') out.push('id and name must be text.');
  if (out.length) return out;

  if (c.model.name !== 'aliev-panfilov') out.push('Only the aliev-panfilov model is implemented.');
  for (const p of ['k', 'a', 'epsilon0', 'mu1', 'mu2'] as const) range(p, c.model[p], LIMITS[p]);
  range('D', c.D, LIMITS.D);
  range('domain.Lx', c.domain.Lx, LIMITS.L);
  range('domain.Ly', c.domain.Ly, LIMITS.L);
  for (const d of ['nx', 'ny'] as const) {
    range(`grid.${d}`, c.grid[d], LIMITS.n);
    if (!Number.isInteger(c.grid[d])) out.push(`grid.${d} must be an integer.`);
  }
  if (out.length) return out;
  const { Lx, Ly } = c.domain;
  const hx = Lx / c.grid.nx;
  const hy = Ly / c.grid.ny;
  if (Math.abs(hx - hy) > 1e-9 * hx) out.push('Cells must be square: Lx/nx must equal Ly/ny.');

  range('time.maxDt', c.time.maxDt, LIMITS.maxDt);
  positive('time.sampleInterval', c.time.sampleInterval);
  positive('time.tEnd', c.time.tEnd);
  if (!(isNum(c.analysis.threshold) && c.analysis.threshold > 0 && c.analysis.threshold < 1))
    out.push('analysis.threshold must lie between 0 and 1.');

  c.regions.forEach((r, i) => { shape(`Region ${i + 1}`, r.shape); kind(`Region ${i + 1}`, r.kind, r.D); });
  if (c.texture) {
    const t = c.texture;
    shape('Texture area', t.within);
    kind('Texture', t.kind, t.D);
    range('Texture coverage', t.coverage, [0, 0.6]);
    range('Texture radius', t.radius, [hx / 2, Math.min(Lx, Ly) / 2]);
    if (!Number.isInteger(t.seed)) out.push('Texture seed must be an integer.');
  }
  c.stimuli.forEach((s, i) => {
    const name = `Stimulus ${i + 1}`;
    shape(name, s.shape);
    range(`${name} amplitude`, s.amplitude, LIMITS.amplitude);
    range(`${name} duration`, s.duration, LIMITS.duration);
    if (!isNum(s.start) || s.start < 0) out.push(`${name} must start at a model time of 0 or later.`);
    if (s.count !== undefined && (!Number.isInteger(s.count) || s.count < 1)) out.push(`${name} count must be a positive integer.`);
    if ((s.count ?? 1) > 1 && !(isNum(s.period) && s.period >= s.duration))
      out.push(`${name} needs a period at least as long as its duration.`);
  });
  if (c.probes.length > 4) out.push('At most four probes are supported.');
  if (new Set(c.probes.map((p) => p.id)).size !== c.probes.length) out.push('Probe names must be unique.');
  for (const e of ['a', 'b'] as const) {
    const el = c.lead[e];
    if (!el || !isNum(el.x) || !isNum(el.y)) out.push(`Electrode ${e.toUpperCase()} needs coordinates.`);
    else range(`Electrode ${e.toUpperCase()} height`, el.z, LIMITS.electrodeZ);
  }
  if (out.length) return out;

  const g = makeGrid(c);
  const tissue = buildTissue(c, g);
  if (tissue.activeCount === 0) out.push('The geometry leaves no tissue.');
  for (const p of c.probes) {
    const cell = locate(g, p.x, p.y);
    if (cell < 0) out.push(`Probe ${p.id} is outside the tissue sheet.`);
    else if (!tissue.mask[cell]) out.push(`Probe ${p.id} is on non-conducting tissue.`);
  }
  return out;
}

export function assertValid(c: unknown): asserts c is ExperimentConfig {
  const problems = findProblems(c);
  if (problems.length) throw new ConfigError(problems);
}
