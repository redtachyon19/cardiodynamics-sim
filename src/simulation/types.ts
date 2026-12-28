export const SOLVER_VERSION = '1.0.0';
export const CONFIG_SCHEMA = 'cardiac-dynamics-lab/experiment';
export const CONFIG_SCHEMA_VERSION = 1;

export interface ModelParams {
  k: number;
  a: number;
  epsilon0: number;
  mu1: number;
  mu2: number;
}

export type Shape =
  | { type: 'rect'; x0: number; y0: number; x1: number; y1: number }
  | { type: 'ellipse'; cx: number; cy: number; rx: number; ry: number };

export interface Region {
  id: string;
  shape: Shape;
  kind: 'insulator' | 'coupling';
  D?: number;
}

export interface Texture {
  seed: number;
  coverage: number;
  radius: number;
  kind: 'insulator' | 'coupling';
  D?: number;
  within: Shape;
}

export interface Stimulus {
  id: string;
  shape: Shape;
  amplitude: number;
  start: number;
  duration: number;
  period?: number;
  count?: number;
}

export interface Probe {
  id: string;
  x: number;
  y: number;
}

export interface Electrode {
  x: number;
  y: number;
  z: number;
}

export interface Lead {
  a: Electrode;
  b: Electrode;
}

export interface ExperimentConfig {
  schema: typeof CONFIG_SCHEMA;
  schemaVersion: number;
  id: string;
  name: string;
  summary: string;
  model: { name: 'aliev-panfilov' } & ModelParams;
  domain: { Lx: number; Ly: number };
  grid: { nx: number; ny: number };
  D: number;
  regions: Region[];
  texture: Texture | null;
  stimuli: Stimulus[];
  time: {
    maxDt: number;
    sampleInterval: number;
    tEnd: number;
  };
  probes: Probe[];
  lead: Lead;
  analysis: {
    threshold: number;
  };
}

export type RunState = 'paused' | 'running' | 'finished' | 'error';

export interface RunEvent {
  t: number;
  kind: 'stimulus' | 'probe' | 'lead' | 'extend' | 'error';
  label: string;
}

export const BASELINE_PARAMS: Readonly<ModelParams> = Object.freeze({
  k: 8, a: 0.1, epsilon0: 0.01, mu1: 0.2, mu2: 0.3,
});
