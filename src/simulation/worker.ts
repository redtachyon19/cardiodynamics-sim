/// <reference lib="webworker" />
/**
 * Runs one SimulationEngine. Steps are executed in short bounded batches so that
 * PAUSE and edits are handled promptly; edits therefore always fall between two
 * complete timesteps. Render buffers are Float32 copies, never the solver state.
 */
import { SimulationEngine } from './engine.ts';
import type { Command, FrameBuffers, Reply } from './protocol.ts';
import type { RunState, Stimulus } from './types.ts';
import { findSingularities } from '../analysis/phase.ts';

const scope = self as unknown as DedicatedWorkerGlobalScope;
const BATCH_MS = 14;
const FRAME_MS = 1000 / 30;
const MAX_BUFFERS = 4;

let engine: SimulationEngine | null = null;
let runId = 0;
let state: RunState = 'paused';
let speed: number | null = 8;
let tEnd = 0;
let frameId = 0;
let sentRows = 0;
let traceReset = true;
let added: Stimulus[] = [];
let pool: FrameBuffers[] = [];
let allocated = 0;

let lastTick = 0;
let owed = 0; // fractional steps carried between batches
let lastFrame = 0;
let looping = false;

// Rate meter over a sliding ~1 s window.
let meter = { since: 0, steps: 0, busy: 0, modelRate: 0, stepsPerSecond: 0 };

const post = (m: Reply, transfer: Transferable[] = []) => scope.postMessage(m, transfer);

function emit(force = false): void {
  if (!engine) return;
  let b = pool.pop();
  if (!b) {
    if (!force && allocated >= MAX_BUFFERS) return; // UI is behind: drop this frame, not the solver
    const n = engine.grid.n;
    b = { u: new Float32Array(n), v: new Float32Array(n), first: new Float32Array(n) };
    allocated++;
  }
  b.u.set(engine.u);
  b.v.set(engine.v);
  b.first.set(engine.firstActivation);
  let uMin = Infinity, uMax = -Infinity, vMax = -Infinity;
  for (let c = 0; c < engine.u.length; c++) {
    const u = engine.u[c];
    if (u < uMin) uMin = u;
    if (u > uMax) uMax = u;
    if (engine.v[c] > vMax) vMax = engine.v[c];
  }
  const traceRows = engine.traces.rowsSince(traceReset ? 0 : sentRows) as Float64Array<ArrayBuffer>;
  sentRows = engine.traces.total;
  post(
    {
      type: 'SNAPSHOT', runId, frameId: ++frameId, state, steps: engine.stepCount, t: engine.time, tEnd,
      ...b, uMin, uMax, vMax,
      excitedFraction: engine.excitedFraction(),
      activatedFraction: engine.activatedFraction(),
      probeActivation: ['A', 'B', 'C', 'D'].map((id) => engine!.probeActivation(id)),
      singularities: findSingularities(engine.grid, engine.tissue.mask, engine.u, engine.v),
      traceRows, traceReset, events: engine.events, addedStimuli: added,
      modelRate: state === 'running' ? meter.modelRate : 0, stepsPerSecond: meter.stepsPerSecond,
    },
    [b.u.buffer, b.v.buffer, b.first.buffer, traceRows.buffer],
  );
  traceReset = false;
  lastFrame = performance.now();
}

function advance(n: number): boolean {
  try {
    engine!.step(n);
    return true;
  } catch (e) {
    state = 'error';
    emit(true);
    post({ type: 'ERROR', runId, message: (e as Error).message, fatal: true });
    return false;
  }
}

function tick(): void {
  if (state !== 'running' || !engine) {
    looping = false;
    return;
  }
  const start = performance.now();
  const last = Math.round(tEnd / engine.dt);
  const wanted = speed === null ? Infinity : owed + ((start - lastTick) / 1000) * (speed / engine.dt);
  lastTick = start;
  let done = 0;
  const target = Math.min(Math.floor(wanted), last - engine.stepCount);
  while (done < target && performance.now() - start < BATCH_MS) {
    const n = Math.min(4, target - done);
    if (!advance(n)) return void (looping = false);
    done += n;
  }
  // Unmet demand is dropped: a slow device plays slower, it never takes larger steps.
  owed = done < target || wanted === Infinity ? 0 : wanted - done;

  const now = performance.now();
  meter.steps += done;
  meter.busy += now - start;
  if (now - meter.since > 1000) {
    meter = {
      since: now, steps: 0, busy: 0,
      modelRate: (meter.steps * engine.dt * 1000) / (now - meter.since),
      stepsPerSecond: meter.busy > 0 ? (meter.steps * 1000) / meter.busy : 0,
    };
  }
  if (engine.stepCount >= last) {
    state = 'finished';
    looping = false;
    emit(true);
    return;
  }
  if (now - lastFrame >= FRAME_MS) emit();
  setTimeout(tick, done > 0 ? 0 : 4);
}

function start(): void {
  state = 'running';
  lastTick = performance.now();
  owed = 0;
  meter = { ...meter, since: lastTick, steps: 0, busy: 0 };
  if (!looping) {
    looping = true;
    tick();
  }
}

function handle(m: Command): void {
  if (m.type === 'INIT') {
    engine = new SimulationEngine(m.config);
    runId = m.runId;
    state = 'paused';
    tEnd = m.config.time.tEnd;
    frameId = 0;
    sentRows = 0;
    traceReset = true;
    added = [];
    pool = [];
    allocated = 0;
    const mask = engine.tissue.mask.slice();
    const D = Float32Array.from(engine.tissue.D);
    post({ type: 'READY', runId, config: engine.config, policy: engine.policy, mask, D, activeCount: engine.tissue.activeCount },
      [mask.buffer, D.buffer]);
    emit(true);
    return;
  }
  if (m.type === 'SPEED') return void (speed = m.value);
  if (m.type === 'RECYCLE') {
    if (engine && m.buffers.u.length === engine.grid.n && pool.length < MAX_BUFFERS) pool.push(m.buffers);
    return;
  }
  if (!engine || state === 'error') return;
  switch (m.type) {
    case 'RUN':
      if (state === 'paused') start();
      return;
    case 'PAUSE':
      if (state !== 'running') return;
      state = 'paused';
      break;
    case 'STEP':
      if (state === 'running' || !advance(m.n)) return;
      break;
    case 'EXTEND':
      tEnd = m.tEnd;
      engine.events.push({ t: engine.time, kind: 'extend', label: `Window extended to ${tEnd}` });
      if (state === 'finished') state = 'paused';
      break;
    case 'ADD_STIMULUS': {
      const s = { ...m.stimulus, start: engine.time };
      engine.addStimulus(s);
      added = [...added, s];
      break;
    }
    case 'SET_PROBES':
      engine.setProbes(m.probes);
      traceReset = true;
      break;
    case 'SET_LEAD':
      engine.setLead(m.lead);
      traceReset = true;
      break;
  }
  emit(true);
}

scope.onmessage = ({ data }: MessageEvent<Command>) => {
  try {
    handle(data);
  } catch (e) {
    const id = data.type === 'INIT' ? data.runId : runId;
    post({ type: 'ERROR', runId: id, message: (e as Error).message, fatal: data.type === 'INIT' });
  }
};
