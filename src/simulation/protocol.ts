/** Typed messages between the UI thread and the simulation worker. */
import type { ExperimentConfig, Lead, Probe, RunEvent, RunState, Stimulus } from './types.ts';
import type { TimestepPolicy } from './integrator.ts';
import type { Singularity } from '../analysis/phase.ts';

export type Command =
  /** Build a new run from a recipe. Used for first load, presets, Apply and Reset. */
  | { type: 'INIT'; runId: number; config: ExperimentConfig }
  | { type: 'RUN' }
  | { type: 'PAUSE' }
  /** Advance exactly n timesteps while paused. */
  | { type: 'STEP'; n: number }
  /** Requested model time per wall-clock second; null = as fast as possible. */
  | { type: 'SPEED'; value: number | null }
  | { type: 'EXTEND'; tEnd: number }
  | { type: 'ADD_STIMULUS'; stimulus: Omit<Stimulus, 'start'> }
  | { type: 'SET_PROBES'; probes: Probe[] }
  | { type: 'SET_LEAD'; lead: Lead }
  /** Hand render buffers back for reuse. */
  | { type: 'RECYCLE'; buffers: FrameBuffers };

export interface FrameBuffers {
  u: Float32Array<ArrayBuffer>;
  v: Float32Array<ArrayBuffer>;
  /** First activation time, NaN where the cell has not activated. */
  first: Float32Array<ArrayBuffer>;
}

export interface Snapshot extends FrameBuffers {
  type: 'SNAPSHOT';
  runId: number;
  frameId: number;
  state: RunState;
  steps: number;
  t: number;
  tEnd: number;
  uMin: number;
  uMax: number;
  vMax: number;
  excitedFraction: number;
  activatedFraction: number;
  /** First activation per probe slot A..D from the full-resolution map. */
  probeActivation: (number | null)[];
  singularities: Singularity[];
  /** Row-major trace rows since the last snapshot; `traceReset` replaces all history. */
  traceRows: Float64Array<ArrayBuffer>;
  traceReset: boolean;
  events: RunEvent[];
  addedStimuli: Stimulus[];
  /** Achieved model time per wall-clock second, and solver steps per busy second. */
  modelRate: number;
  stepsPerSecond: number;
}

export type Reply =
  | {
      type: 'READY'; runId: number; config: ExperimentConfig; policy: TimestepPolicy;
      mask: Uint8Array<ArrayBuffer>; D: Float32Array<ArrayBuffer>; activeCount: number;
    }
  | Snapshot
  /** fatal: the numerical state is unusable; otherwise only the request was refused. */
  | { type: 'ERROR'; runId: number; message: string; fatal: boolean };
