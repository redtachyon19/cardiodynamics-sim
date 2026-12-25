/**
 * Headless tissue simulation: owns the state arrays, advances them, records
 * activation maps, probe traces and the virtual lead. No knowledge of workers,
 * React or rendering.
 */
import {
  type ExperimentConfig, type Lead, type ModelParams, type Probe, type RunEvent, type Stimulus,
} from './types.ts';
import { buildTissue, cellX, cellY, locate, makeGrid, type Grid, type Tissue } from './grid.ts';
import { applyDiffusion, buildConductance, type Conductance } from './diffusion.ts';
import { chooseTimestep, eulerStep, stateLimits, type StateLimits, type TimestepPolicy } from './integrator.ts';
import { compileStimulus, stimulusAmplitude, type CompiledStimulus } from './stimuli.ts';
import { assertValid } from './validate.ts';
import { leadSignal, leadWeights } from '../analysis/lead.ts';
import { TraceBuffer } from '../analysis/traces.ts';
import { activatedFraction, excitedFraction } from '../analysis/metrics.ts';

export const MAX_PROBES = 4;
/** Trace columns: t, lead, excited fraction, then u and v for each probe slot. */
export const TRACE_COLUMNS = 3 + 2 * MAX_PROBES;
export const TRACE_CAPACITY = 20000;

export class NumericalError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'NumericalError';
  }
}

export class SimulationEngine {
  readonly config: ExperimentConfig;
  readonly params: ModelParams;
  readonly grid: Grid;
  readonly tissue: Tissue;
  readonly conductance: Conductance;
  readonly policy: TimestepPolicy;
  readonly dt: number;

  u: Float64Array;
  v: Float64Array;
  private uNext: Float64Array;
  private vNext: Float64Array;
  private readonly rhs: Float64Array;
  private readonly limits: StateLimits;

  stepCount = 0;
  /** First upward threshold crossing per cell; NaN if none. */
  readonly firstActivation: Float64Array;
  /** Number of upward crossings per cell. */
  readonly activationCount: Uint16Array;

  private stimuli: CompiledStimulus[];
  probes: Probe[] = [];
  private probeCells: number[] = [];
  lead: Lead;
  private weights: Float64Array;
  readonly traces = new TraceBuffer(TRACE_COLUMNS, TRACE_CAPACITY);
  readonly events: RunEvent[] = [];
  failed: string | null = null;

  constructor(config: ExperimentConfig) {
    assertValid(config);
    this.config = structuredClone(config);
    const { k, a, epsilon0, mu1, mu2 } = config.model;
    this.params = { k, a, epsilon0, mu1, mu2 };
    this.grid = makeGrid(config);
    this.tissue = buildTissue(config, this.grid);
    this.conductance = buildConductance(this.grid, this.tissue);
    this.policy = chooseTimestep(config.time.maxDt, this.conductance.maxRow, config.time.sampleInterval);
    this.dt = this.policy.dt;
    this.limits = stateLimits(this.params);
    const n = this.grid.n;
    this.u = new Float64Array(n);
    this.v = new Float64Array(n);
    this.uNext = new Float64Array(n);
    this.vNext = new Float64Array(n);
    this.rhs = new Float64Array(n);
    this.firstActivation = new Float64Array(n).fill(NaN);
    this.activationCount = new Uint16Array(n);
    this.stimuli = config.stimuli.map((s) => compileStimulus(this.grid, this.tissue, s));
    this.lead = structuredClone(config.lead);
    this.weights = leadWeights(this.grid, this.tissue.mask, this.lead);
    this.assignProbes(config.probes);
    this.recordSample();
  }

  /** Model time, always derived from the integer step counter. */
  get time(): number { return this.stepCount * this.dt; }

  step(n = 1): void {
    if (this.failed) throw new NumericalError(this.failed);
    for (let s = 0; s < n; s++) {
      const t = this.time;
      applyDiffusion(this.grid, this.conductance, this.u, this.rhs);
      for (const { spec, cells } of this.stimuli) {
        const I = stimulusAmplitude(spec, t, this.dt);
        if (I !== 0) for (let q = 0; q < cells.length; q++) this.rhs[cells[q]] += I;
      }
      const bad = eulerStep(
        this.u, this.v, this.uNext, this.vNext, this.rhs, this.params, this.dt, t,
        this.config.analysis.threshold, this.limits,
        this.firstActivation, this.activationCount,
      );
      [this.u, this.uNext] = [this.uNext, this.u];
      [this.v, this.vNext] = [this.vNext, this.v];
      this.stepCount++;
      if (bad >= 0) {
        const { nx } = this.grid;
        const x = cellX(this.grid, bad % nx).toFixed(2);
        const y = cellY(this.grid, Math.floor(bad / nx)).toFixed(2);
        this.failed =
          `The state left the permitted range at t = ${this.time.toFixed(3)}, position (${x}, ${y}): ` +
          `u = ${this.u[bad].toPrecision(4)}, v = ${this.v[bad].toPrecision(4)}. ` +
          'Reset the run, and reduce the maximum timestep or the stimulus amplitude.';
        this.events.push({ t: this.time, kind: 'error', label: this.failed });
        throw new NumericalError(this.failed);
      }
      if (this.stepCount % this.policy.stepsPerSample === 0) this.recordSample();
    }
  }

  /** Advance to the sample time nearest to `t` (never backwards). */
  runTo(t: number): void {
    const target = Math.round(t / this.dt);
    if (target > this.stepCount) this.step(target - this.stepCount);
  }

  /** Lead value of the current state, with L(u) evaluated from exactly that state. */
  leadValue(): number {
    applyDiffusion(this.grid, this.conductance, this.u, this.rhs); // rhs is scratch between steps
    return leadSignal(this.grid, this.weights, this.rhs);
  }

  excitedFraction(): number {
    return excitedFraction(this.u, this.tissue.mask, this.tissue.activeCount, this.config.analysis.threshold);
  }

  activatedFraction(): number {
    return activatedFraction(this.activationCount, this.tissue.activeCount);
  }

  private recordSample(): void {
    const row = new Float64Array(TRACE_COLUMNS).fill(NaN);
    row[0] = this.time;
    row[1] = this.leadValue();
    row[2] = this.excitedFraction();
    this.probeCells.forEach((c, p) => {
      if (c < 0) return;
      row[3 + 2 * p] = this.u[c];
      row[4 + 2 * p] = this.v[c];
    });
    this.traces.push(row);
  }

  /** Slot of a probe id: A..D map to fixed columns so colours follow the probe. */
  static slot(id: string): number { return 'ABCD'.indexOf(id); }

  private assignProbes(probes: Probe[]): void {
    const cells = new Array<number>(MAX_PROBES).fill(-1);
    for (const p of probes) {
      const s = SimulationEngine.slot(p.id);
      const c = locate(this.grid, p.x, p.y);
      if (s < 0) throw new RangeError(`Probe names must be A to D, got "${p.id}".`);
      if (c < 0 || !this.tissue.mask[c]) throw new RangeError(`Probe ${p.id} must be placed on tissue.`);
      cells[s] = c;
    }
    this.probes = structuredClone(probes);
    this.probeCells = cells;
  }

  /** Move, add or remove probes. A changed probe loses its earlier history, others keep theirs. */
  setProbes(probes: Probe[]): void {
    const before = this.probeCells;
    this.assignProbes(probes);
    this.probeCells.forEach((c, s) => {
      if (c === before[s]) return;
      this.traces.blankColumn(3 + 2 * s);
      this.traces.blankColumn(4 + 2 * s);
      if (this.stepCount > 0)
        this.events.push({ t: this.time, kind: 'probe', label: `Probe ${'ABCD'[s]} ${c < 0 ? 'removed' : 'placed'}` });
    });
  }

  /** Move the electrodes. Never touches u or v; the previous lead's signal is discarded. */
  setLead(lead: Lead): void {
    this.lead = structuredClone(lead);
    this.weights = leadWeights(this.grid, this.tissue.mask, this.lead);
    this.traces.blankColumn(1);
    if (this.stepCount > 0) this.events.push({ t: this.time, kind: 'lead', label: 'Electrodes moved' });
  }

  /** Schedule an extra stimulus; it is logged as a model-time event. */
  addStimulus(spec: Stimulus): void {
    if (spec.start < this.time - 1e-12) throw new RangeError('A stimulus cannot start in the past.');
    const compiled = compileStimulus(this.grid, this.tissue, spec);
    if (compiled.cells.length === 0) throw new RangeError('The stimulus does not cover any tissue.');
    this.stimuli.push(compiled);
    this.events.push({ t: spec.start, kind: 'stimulus', label: `Added stimulus ${spec.id}` });
  }

  /** All stimuli delivered so far or scheduled, including those added during the run. */
  get stimulusSpecs(): Stimulus[] { return this.stimuli.map((s) => s.spec); }

  /** First activation time at a probe from the full-resolution activation map. */
  probeActivation(id: string): number | null {
    const c = this.probeCells[SimulationEngine.slot(id)];
    return c === undefined || c < 0 || this.activationCount[c] === 0 ? null : this.firstActivation[c];
  }
}
