import type { ExperimentConfig, Lead, Probe, RunEvent, RunState, Stimulus } from '../model/types.ts';
import type { TimestepPolicy } from '../model/integrator.ts';
import type { Singularity } from '../analysis/phase.ts';

export type Command =
  | { type: 'INIT'; runId: number; config: ExperimentConfig }
  | { type: 'RUN' }
  | { type: 'PAUSE' }
  | { type: 'STEP'; n: number }
  | { type: 'SPEED'; value: number | null }
  | { type: 'EXTEND'; tEnd: number }
  | { type: 'ADD_STIMULUS'; stimulus: Omit<Stimulus, 'start'> }
  | { type: 'SET_PROBES'; probes: Probe[] }
  | { type: 'SET_LEAD'; lead: Lead }
  | { type: 'RECYCLE'; buffers: FrameBuffers };

export interface FrameBuffers {
  u: Float32Array<ArrayBuffer>;
  v: Float32Array<ArrayBuffer>;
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
  probeActivation: (number | null)[];
  singularities: Singularity[];
  traceRows: Float64Array<ArrayBuffer>;
  traceReset: boolean;
  events: RunEvent[];
  addedStimuli: Stimulus[];
  modelRate: number;
  stepsPerSecond: number;
}

export type Reply =
  | {
      type: 'READY'; runId: number; config: ExperimentConfig; policy: TimestepPolicy;
      mask: Uint8Array<ArrayBuffer>; D: Float32Array<ArrayBuffer>; activeCount: number;
    }
  | Snapshot
  | { type: 'ERROR'; runId: number; message: string; fatal: boolean };
