/// <reference lib="webworker" />
import { serve } from '../../shared/simWorker.ts';
import { ContractionEngine } from '../model/engine.ts';
import { DURATION } from '../model/experiments.ts';
import type { ContractionFrame } from './protocol.ts';

serve({
  end: DURATION,
  create: (s: ContractionEngine['settings']) => new ContractionEngine(s),
  change: (sim, s) => sim.change({ strength: s.strength, lag: s.lag, fibreAngle: s.fibreAngle }),
  frame: (sim) => {
    const frame: ContractionFrame = {
      positions: Float32Array.from(sim.sheet.x), signal: Float32Array.from(sim.signal.u),
      tension: Float32Array.from(sim.sheet.tension), stretch: Float32Array.from(sim.stretch),
    };
    return { frame, transfer: Object.values(frame).map((a: Float32Array) => a.buffer as ArrayBuffer) };
  },
});
