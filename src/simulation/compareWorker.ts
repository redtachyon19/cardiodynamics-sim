/// <reference lib="webworker" />
/** Advances two engines to the same model times and reports paired frames. */
import { SimulationEngine } from './engine.ts';
import type { ExperimentConfig } from './types.ts';

export interface CompareRequest { runId: number; a: ExperimentConfig; b: ExperimentConfig; tEnd: number }
export interface CompareSide {
  u: Float32Array<ArrayBuffer>; first: Float32Array<ArrayBuffer>; mask: Uint8Array<ArrayBuffer>;
  /** t, lead, excited fraction, uA, vA, uB, vB, ... */
  columns: Float64Array[];
  activation: (number | null)[]; activated: number; dt: number;
}
export type CompareReply =
  | { type: 'FRAME'; runId: number; t: number; done: boolean; sides: [CompareSide, CompareSide] }
  | { type: 'ERROR'; runId: number; message: string };

const scope = self as unknown as DedicatedWorkerGlobalScope;
let current = 0;

const side = (e: SimulationEngine): CompareSide => ({
  u: Float32Array.from(e.u), first: Float32Array.from(e.firstActivation), mask: e.tissue.mask.slice(),
  columns: Array.from({ length: e.traces.columns }, (_, k) => e.traces.column(k)),
  activation: ['A', 'B', 'C', 'D'].map((id) => e.probeActivation(id)), activated: e.activatedFraction(), dt: e.dt,
});

scope.onmessage = ({ data }: MessageEvent<CompareRequest>) => {
  const { runId, tEnd } = data;
  current = runId;
  const fail = (e: unknown) => scope.postMessage({ type: 'ERROR', runId, message: (e as Error).message } satisfies CompareReply);
  let engines: [SimulationEngine, SimulationEngine];
  try { engines = [new SimulationEngine(data.a), new SimulationEngine(data.b)]; } catch (e) { return fail(e); }
  const every = data.a.time.sampleInterval; // both timesteps divide this exactly
  let k = 0;
  let lastPost = 0;
  const tick = () => {
    if (runId !== current) return;
    const start = performance.now();
    try {
      while (k * every < tEnd - 1e-9 && performance.now() - start < 40) {
        k++;
        engines.forEach((e) => e.step(e.policy.stepsPerSample));
      }
    } catch (e) { return fail(e); }
    const done = k * every >= tEnd - 1e-9;
    if (done || performance.now() - lastPost > 90) {
      lastPost = performance.now();
      const sides: [CompareSide, CompareSide] = [side(engines[0]), side(engines[1])];
      scope.postMessage({ type: 'FRAME', runId, t: k * every, done, sides } satisfies CompareReply,
        sides.flatMap((s) => [s.u.buffer, s.first.buffer, s.mask.buffer]));
    }
    if (!done) setTimeout(tick, 0);
  };
  tick();
};
