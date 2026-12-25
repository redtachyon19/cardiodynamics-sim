/**
 * Model and experiment configuration.
 *
 * Everything is in normalized model units: u and v are dimensionless, lengths
 * are "model length" (mL in code comments only), times are "model time" (tu).
 * No conversion to mV, ms or mm is defined anywhere in this project.
 */

export const SOLVER_VERSION = '1.0.0';
export const CONFIG_SCHEMA = 'cardiac-dynamics-lab/experiment';
export const CONFIG_SCHEMA_VERSION = 1;

/** Constants of the Aliev–Panfilov reaction terms. */
export interface ModelParams {
  /** Strength of the local nonlinear reaction. */
  k: number;
  /** Cubic excitation-threshold parameter. */
  a: number;
  /** Baseline factor of the recovery kinetics. */
  epsilon0: number;
  /** State-dependent recovery coefficient. */
  mu1: number;
  /** Recovery denominator offset (> 0). */
  mu2: number;
}

/** Regions are defined in model coordinates; a cell belongs if its centre does. */
export type Shape =
  | { type: 'rect'; x0: number; y0: number; x1: number; y1: number }
  | { type: 'ellipse'; cx: number; cy: number; rx: number; ry: number };

/** A tissue modification. Later regions override earlier ones. */
export interface Region {
  id: string;
  shape: Shape;
  /** 'insulator' removes cells from the tissue; 'coupling' sets a positive local D. */
  kind: 'insulator' | 'coupling';
  /** Local D for kind = 'coupling'. Ignored for insulators. */
  D?: number;
}

/** Reproducible random texture made of discs with a fixed seed. */
export interface Texture {
  seed: number;
  /** Target fraction of the texture's bounding shape covered by discs, 0..0.6. */
  coverage: number;
  /** Disc radius in model length. */
  radius: number;
  kind: 'insulator' | 'coupling';
  D?: number;
  /** Only cells inside this shape are affected. */
  within: Shape;
}

export interface Stimulus {
  id: string;
  shape: Shape;
  /** Additive source in the u equation, normalized u per model time. */
  amplitude: number;
  /** Onset of the first pulse, model time. */
  start: number;
  /** Pulse duration, model time. */
  duration: number;
  /** Pulse-to-pulse interval for repeated pulses, model time. */
  period?: number;
  /** Number of pulses (default 1). */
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
  /** Height above the sheet (> 0). */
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
  /** Uniform baseline coupling, model length² / model time. */
  D: number;
  regions: Region[];
  texture: Texture | null;
  stimuli: Stimulus[];
  time: {
    /** Upper limit requested for the timestep; the engine may lower it. */
    maxDt: number;
    /** Cadence of probe and lead sampling, model time. */
    sampleInterval: number;
    /** Observation window, model time. */
    tEnd: number;
  };
  probes: Probe[];
  lead: Lead;
  analysis: {
    /** u level that defines "activated". A numerical definition, not a clinical one. */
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
