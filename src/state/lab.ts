/**
 * UI-side owner of one simulation run: talks to the worker, keeps traces and a
 * bounded replay history, and publishes
 *   - frames, imperatively, for canvases and charts (up to 30 Hz), and
 *   - a small immutable `LabState` for React (throttled to ~6 Hz).
 */
import type { Command, FrameBuffers, Reply, Snapshot } from '../simulation/protocol.ts';
import type { TimestepPolicy } from '../simulation/integrator.ts';
import type { ExperimentConfig, Lead, Probe, RunEvent, RunState, Stimulus } from '../simulation/types.ts';
import { SOLVER_VERSION } from '../simulation/types.ts';
import { makeGrid, sampledPosition, type Grid } from '../simulation/grid.ts';
import { detectActionPotentials, type ActionPotential } from '../analysis/activation.ts';
import { planarVelocity, uniformBetween } from '../analysis/metrics.ts';
import type { RunSummary } from '../analysis/export.ts';
import { findSingularities, type Singularity } from '../analysis/phase.ts';
import { TRACE_COLUMNS } from '../simulation/engine.ts';

const HISTORY_FRAMES = 160;
const HISTORY_BYTES = 120e6;
const UI_MS = 160;

export interface RunInfo {
  config: ExperimentConfig;
  policy: TimestepPolicy;
  grid: Grid;
  mask: Uint8Array;
  D: Float32Array;
  Dmax: number;
}

export interface ProbeMetrics { id: string; activation: number | null; beats: number; last: ActionPotential | null }

export interface LabState {
  run: RunInfo | null;
  state: RunState | 'loading';
  t: number;
  tEnd: number;
  steps: number;
  excited: number;
  activated: number;
  uMin: number;
  uMax: number;
  tips: number;
  probes: Probe[];
  lead: Lead | null;
  metrics: ProbeMetrics[];
  velocity: { value: number | null; reason?: string };
  events: RunEvent[];
  added: Stimulus[];
  modelRate: number;
  stepsPerSecond: number;
  speed: number | null;
  /** Fatal numerical or configuration error. */
  error: string | null;
  /** Refused request, shown briefly. */
  notice: string | null;
  /** Model time of the stored frame on display, or null when live. */
  replay: number | null;
}

export interface DisplayFrame {
  t: number;
  u: Float32Array;
  v: Float32Array;
  first: Float32Array;
  tips: Singularity[];
  uMin: number;
  uMax: number;
  replay: boolean;
}

interface Stored { t: number; u: Float32Array; v: Float32Array }

export class LabController {
  private worker: Worker;
  private runId = 0;
  private live: Snapshot | null = null;
  private history: Stored[] = [];
  private historyStep = 1;
  private replayFrame: Stored | null = null;
  private frameSubs = new Set<() => void>();
  private stateSubs = new Set<() => void>();
  private uiTimer = 0;
  private resumeOnVisible = false;
  private autoRun = false;
  /** Column-major traces; see TRACE_COLUMNS. */
  traces: number[][] = [];
  state: LabState = {
    run: null, state: 'loading', t: 0, tEnd: 0, steps: 0, excited: 0, activated: 0, uMin: 0, uMax: 0, tips: 0,
    probes: [], lead: null, metrics: [], velocity: { value: null }, events: [], added: [],
    modelRate: 0, stepsPerSecond: 0, speed: 8, error: null, notice: null, replay: null,
  };

  constructor() {
    this.worker = new Worker(new URL('../simulation/worker.ts', import.meta.url), { type: 'module' });
    this.worker.onmessage = ({ data }: MessageEvent<Reply>) => this.receive(data);
    this.worker.onerror = (e) => this.set({ state: 'error', error: `The simulation worker failed to start. ${e.message ?? ''}` });
    document.addEventListener('visibilitychange', () => {
      // Never simulate unseen: pause, and resume from the same step.
      if (document.hidden && this.state.state === 'running') { this.resumeOnVisible = true; this.pause(); }
      else if (!document.hidden && this.resumeOnVisible) { this.resumeOnVisible = false; this.run(); }
    });
  }

  // --- subscriptions -------------------------------------------------------
  onFrame = (f: () => void) => { this.frameSubs.add(f); return () => void this.frameSubs.delete(f); };
  onState = (f: () => void) => { this.stateSubs.add(f); return () => void this.stateSubs.delete(f); };
  getState = () => this.state;
  private set(p: Partial<LabState>) {
    this.state = { ...this.state, ...p };
    this.stateSubs.forEach((f) => f());
  }
  private frameChanged() { this.frameSubs.forEach((f) => f()); }
  private send(c: Command, transfer: Transferable[] = []) { this.worker.postMessage(c, transfer); }

  // --- commands ------------------------------------------------------------
  /** Start a new run. The previous run's frames are ignored from here on. */
  load(config: ExperimentConfig, autoRun = false) {
    this.runId++;
    this.autoRun = autoRun;
    this.replayFrame = null;
    this.set({ state: 'loading', error: null, notice: null, replay: null });
    this.send({ type: 'INIT', runId: this.runId, config });
  }
  reset() {
    const c = this.state.run?.config;
    // Probe and electrode placements survive a reset; interactive stimuli do not.
    if (c) this.load({ ...c, probes: this.state.probes, lead: this.state.lead ?? c.lead });
  }
  run() {
    if (this.state.state === 'finished') return this.extend();
    this.leaveReplay();
    this.send({ type: 'RUN' });
    if (this.state.state === 'paused') this.set({ state: 'running', notice: null });
  }
  pause() { this.send({ type: 'PAUSE' }); }
  toggle() { if (this.state.state === 'running') this.pause(); else this.run(); }
  step(n: number) { this.leaveReplay(); this.send({ type: 'STEP', n }); }
  extend() {
    const { run, tEnd } = this.state;
    if (!run) return;
    this.leaveReplay();
    this.send({ type: 'EXTEND', tEnd: tEnd + run.config.time.tEnd });
    this.send({ type: 'RUN' });
    this.set({ state: 'running' });
  }
  setSpeed(value: number | null) { this.send({ type: 'SPEED', value }); this.set({ speed: value }); }
  stimulate(s: Omit<Stimulus, 'start'>) { this.leaveReplay(); this.send({ type: 'ADD_STIMULUS', stimulus: s }); }
  setProbes(probes: Probe[]) { this.set({ probes }); this.send({ type: 'SET_PROBES', probes }); }
  setLead(lead: Lead) { this.set({ lead }); this.send({ type: 'SET_LEAD', lead }); }
  notice(text: string | null) { this.set({ notice: text }); }

  // --- replay --------------------------------------------------------------
  /** Show the stored frame nearest to t. Only computed frames are shown, never interpolated ones. */
  scrub(t: number) {
    if (this.state.state === 'running') this.pause();
    if (!this.history.length || !this.live) return;
    const best = this.history.reduce((a, b) => (Math.abs(b.t - t) < Math.abs(a.t - t) ? b : a));
    if (Math.abs(this.live.t - t) <= Math.abs(best.t - t)) return this.leaveReplay();
    this.replayFrame = best;
    this.set({ replay: best.t });
    this.frameChanged();
  }
  leaveReplay() {
    if (!this.replayFrame) return;
    this.replayFrame = null;
    this.set({ replay: null });
    this.frameChanged();
  }

  frame(): DisplayFrame | null {
    const { live, replayFrame: r, state: { run } } = this;
    if (!live || !run) return null;
    if (!r) return { ...live, tips: live.singularities, replay: false };
    let uMin = Infinity, uMax = -Infinity;
    for (const x of r.u) { if (x < uMin) uMin = x; if (x > uMax) uMax = x; }
    return { ...r, first: live.first, tips: findSingularities(run.grid, run.mask, r.u, r.v), uMin, uMax, replay: true };
  }

  // --- replies -------------------------------------------------------------
  private receive(m: Reply) {
    if (m.runId !== this.runId) return; // stale run
    if (m.type === 'READY') {
      const grid = makeGrid(m.config);
      const bytes = grid.n * 8;
      const frames = Math.max(20, Math.min(HISTORY_FRAMES, Math.floor(HISTORY_BYTES / bytes)));
      this.history = [];
      this.historyStep = m.config.time.tEnd / frames;
      this.live = null;
      this.traces = Array.from({ length: TRACE_COLUMNS }, () => []);
      this.set({
        run: { config: m.config, policy: m.policy, grid, mask: m.mask, D: m.D, Dmax: m.D.reduce((a, b) => Math.max(a, b), 0) },
        probes: m.config.probes, lead: m.config.lead, state: 'paused', error: null,
      });
      if (this.autoRun) this.run();
      return;
    }
    if (m.type === 'ERROR') {
      this.set(m.fatal ? { state: 'error', error: m.message } : { notice: m.message, probes: this.state.probes });
      return;
    }
    this.acceptSnapshot(m);
  }

  private acceptSnapshot(m: Snapshot) {
    const old = this.live;
    this.live = m;
    if (old) {
      const buffers: FrameBuffers = { u: old.u, v: old.v, first: old.first };
      this.send({ type: 'RECYCLE', buffers }, [old.u.buffer, old.v.buffer, old.first.buffer]);
    }
    if (m.traceReset) this.traces = Array.from({ length: TRACE_COLUMNS }, () => []);
    for (let r = 0; r < m.traceRows.length; r += TRACE_COLUMNS)
      for (let k = 0; k < TRACE_COLUMNS; k++) this.traces[k].push(m.traceRows[r + k]);

    const lastStored = this.history.at(-1);
    if (!lastStored || m.t >= lastStored.t + this.historyStep) {
      this.history.push({ t: m.t, u: m.u.slice(), v: m.v.slice() });
      if (this.history.length > HISTORY_FRAMES) {
        // Thin instead of growing: keep every second frame at twice the spacing.
        this.history = this.history.filter((_, i) => i % 2 === 0);
        this.historyStep *= 2;
      }
    }
    this.frameChanged();
    if (m.state !== 'running' || m.state !== this.state.state) this.publish();
    else if (!this.uiTimer) this.uiTimer = window.setTimeout(() => this.publish(), UI_MS);
  }

  private publish() {
    clearTimeout(this.uiTimer);
    this.uiTimer = 0;
    const m = this.live;
    const { run, probes } = this.state;
    if (!m || !run) return;
    const th = run.config.analysis.threshold;
    const metrics = probes.map((p): ProbeMetrics => {
      const slot = 'ABCD'.indexOf(p.id);
      const aps = detectActionPotentials(this.traces[0], this.traces[3 + 2 * slot], th);
      return { id: p.id, activation: m.probeActivation[slot], beats: aps.length, last: aps.findLast((a) => a.status === 'complete') ?? aps.at(-1) ?? null };
    });
    const [a, b] = ['A', 'B'].map((id) => {
      const p = probes.find((q) => q.id === id);
      return p && { ...sampledPosition(run.grid, p.x, p.y), t: metrics.find((q) => q.id === id)!.activation };
    });
    this.set({
      state: m.state === 'paused' && this.state.state === 'running' && m.steps === 0 ? 'running' : m.state,
      t: m.t, tEnd: m.tEnd, steps: m.steps, excited: m.excitedFraction, activated: m.activatedFraction,
      uMin: m.uMin, uMax: m.uMax, tips: m.singularities.length, metrics,
      velocity: a && b ? planarVelocity(a, b, { minDt: 10 * run.policy.dt, maxDy: 2 * run.grid.h, uniform: uniformBetween(run.grid, run.D, a, b) }) : { value: null, reason: 'needs probes A and B' },
      events: m.events, added: m.addedStimuli, modelRate: m.modelRate, stepsPerSecond: m.stepsPerSecond,
    });
  }

  summary(): RunSummary | null {
    const { run, state, t, steps, metrics, velocity, excited, activated, events } = this.state;
    if (!run) return null;
    return {
      experiment: run.config.name, solverVersion: SOLVER_VERSION, status: state, modelTime: t, steps,
      dt: run.policy.dt, dtLimitedBy: run.policy.limitedBy,
      grid: { nx: run.grid.nx, ny: run.grid.ny, h: run.grid.h },
      metrics: {
        excitedFraction: excited, cumulativeActivatedFraction: activated,
        planarVelocityAB: velocity.value, planarVelocityUnavailableBecause: velocity.reason ?? null,
        probes: metrics.map((p) => ({ id: p.id, firstActivation: p.activation, activations: p.beats, modelAPD90: p.last?.apd90 ?? null })),
      },
      events,
    };
  }
}
