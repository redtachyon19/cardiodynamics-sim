import { CONFIG_SCHEMA, CONFIG_SCHEMA_VERSION, BASELINE_PARAMS, type ExperimentConfig, type Stimulus } from '../../electricity/model/types.ts';
import type { Support } from './sheet.ts';

export type ExperimentId = 'together' | 'wave' | 'spiral';

export interface ContractionSettings {
  experiment: ExperimentId;
  strength: number;
  lag: number;
  fibreAngle: number;
  support: Support;
}

export const SIZE = 76.8;
export const CELLS = 144;
export const ELEMENTS = 24;
export const BEAT_PERIOD = 60;
export const DURATION = 300;

export const EXPERIMENTS: { id: ExperimentId; name: string; summary: string }[] = [
  { id: 'together', name: 'All together', summary: 'Every spot is excited at the same moment, so the whole sheet pulls at once. This is the strongest squeeze.' },
  { id: 'wave', name: 'Wave from the left', summary: 'The signal starts at the left edge. The left side pulls first while the right side is still relaxed.' },
  { id: 'spiral', name: 'Spiral', summary: 'The signal circles instead of passing. Some part always pulls while another relaxes, so the sheet never squeezes or rests as a whole.' },
];

export const LIMITS = { strength: [0, 1.5], lag: [1, 20], fibreAngle: [-90, 90] } as const;

export const DEFAULTS: ContractionSettings = { experiment: 'wave', strength: 0.8, lag: 5, fibreAngle: 0, support: 'free' };

export function checkSettings(s: ContractionSettings): void {
  for (const key of Object.keys(LIMITS) as (keyof typeof LIMITS)[]) {
    const [lo, hi] = LIMITS[key];
    if (!(s[key] >= lo && s[key] <= hi)) throw new RangeError(`${key} must be between ${lo} and ${hi}.`);
  }
}

const strip = (id: string, x1: number, y1: number, start: number, beats = 1): Stimulus => ({
  id, shape: { type: 'rect', x0: 0, y0: 0, x1, y1 }, amplitude: 1.2, start, duration: 1,
  ...(beats > 1 ? { period: BEAT_PERIOD, count: beats } : {}),
});

const STIMULI: Record<ExperimentId, Stimulus[]> = {
  together: [strip('S1', SIZE, SIZE, 0, 5)],
  wave: [strip('S1', 2, SIZE, 0, 5)],
  spiral: [strip('S1', 2, SIZE, 0), strip('S2', SIZE / 2, SIZE / 2, 47)],
};

export function electricalConfig(id: ExperimentId): ExperimentConfig {
  const electrode = (x: number) => ({ x, y: SIZE / 2, z: 10 });
  return {
    schema: CONFIG_SCHEMA, schemaVersion: CONFIG_SCHEMA_VERSION, id, name: id, summary: '',
    model: { name: 'aliev-panfilov', ...BASELINE_PARAMS },
    domain: { Lx: SIZE, Ly: SIZE }, grid: { nx: CELLS, ny: CELLS }, D: 1, regions: [], texture: null,
    stimuli: STIMULI[id],
    time: { maxDt: 0.0125, sampleInterval: 0.25, tEnd: DURATION },
    probes: [{ id: 'A', x: SIZE / 2, y: SIZE / 2 }],
    lead: { a: electrode(8), b: electrode(SIZE - 8) },
    analysis: { threshold: 0.5 },
  };
}
