import { SimulationEngine } from '../../electricity/model/engine.ts';
import { BEAT_PERIOD, CELLS, checkSettings, ELEMENTS, electricalConfig, SIZE, type ContractionSettings } from './experiments.ts';
import { Sheet } from './sheet.ts';

export const INTERVAL = 0.25;
const mean = (a: ArrayLike<number>) => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i]; return s / a.length; };

export interface Sample {
  time: number;
  excited: number;
  tension: number;
  shortening: number;
  thickening: number;
  pull: number;
}

export function advanceTension(T: Float64Array, drive: ArrayLike<number>, strength: number, lag: number, dt: number): void {
  const keep = Math.exp(-dt / lag);
  for (let e = 0; e < T.length; e++) T[e] = T[e] * keep + strength * drive[e] * (1 - keep);
}

export function swing(samples: readonly Sample[], window = BEAT_PERIOD): number | null {
  const end = samples.at(-1)?.time ?? 0;
  if (end < window) return null;
  let lo = Infinity, hi = -Infinity;
  for (let i = samples.length - 1; i >= 0 && samples[i].time >= end - window; i--) {
    lo = Math.min(lo, samples[i].shortening);
    hi = Math.max(hi, samples[i].shortening);
  }
  return hi - lo;
}

export class ContractionEngine {
  settings: ContractionSettings;
  readonly signal: SimulationEngine;
  readonly sheet: Sheet;
  readonly stretch: Float64Array<ArrayBuffer>;
  readonly samples: Sample[] = [];
  count = 0;
  private drive: Float64Array;
  private previous: Float64Array;
  private middle: Float64Array;

  constructor(settings: ContractionSettings, elements = ELEMENTS) {
    checkSettings(settings);
    this.settings = { ...settings };
    this.signal = new SimulationEngine(electricalConfig(settings.experiment));
    this.sheet = new Sheet(elements, SIZE, settings.support, settings.fibreAngle);
    this.stretch = this.sheet.fibreStretch();
    this.drive = this.averageSignal(new Float64Array(elements ** 2));
    this.previous = Float64Array.from(this.drive);
    this.middle = new Float64Array(elements ** 2);
    this.samples.push(this.sample());
  }

  get time(): number { return this.count * INTERVAL; }

  private averageSignal(out: Float64Array): Float64Array {
    out.fill(0);
    const { u } = this.signal;
    const { n } = this.sheet;
    const per = CELLS / n;
    for (let j = 0; j < CELLS; j++) for (let i = 0; i < CELLS; i++)
      out[Math.floor(j / per) * n + Math.floor(i / per)] += u[j * CELLS + i];
    for (let e = 0; e < out.length; e++) out[e] /= per ** 2;
    return out;
  }

  advance(): Sample {
    this.count++;
    this.signal.runTo(this.time);
    [this.previous, this.drive] = [this.drive, this.previous];
    this.averageSignal(this.drive);
    for (let e = 0; e < this.middle.length; e++) this.middle[e] = 0.5 * (this.previous[e] + this.drive[e]);
    advanceTension(this.sheet.tension, this.middle, this.settings.strength, this.settings.lag, INTERVAL);
    const report = this.sheet.solve(1e-7);
    if (!report.converged) throw new Error(`The shape of the sheet could not be solved at t = ${this.time.toFixed(2)}. Reduce the pulling strength and reset.`);
    if (this.settings.support === 'free') this.sheet.recentre();
    this.sheet.fibreStretch(this.stretch);
    const s = this.sample();
    this.samples.push(s);
    return s;
  }

  change(p: Partial<Pick<ContractionSettings, 'strength' | 'lag' | 'fibreAngle'>>): void {
    const next = { ...this.settings, ...p };
    checkSettings(next);
    this.settings = next;
    this.sheet.setFibreAngle(next.fibreAngle);
  }

  private sample(): Sample {
    return {
      time: this.time,
      excited: this.signal.excitedFraction(),
      tension: mean(this.sheet.tension),
      shortening: 1 - mean(this.stretch),
      thickening: SIZE ** 2 / this.sheet.area() - 1,
      pull: this.settings.support === 'ends' ? this.sheet.pullOnLeftEdge() : NaN,
    };
  }
}
