/// <reference lib="webworker" />
import { serve } from '../../shared/simWorker.ts';
import { FlowEngine } from '../model/engine.ts';
import { DURATION, type FlowSettings } from '../model/experiments.ts';
import { takeFrame } from './frame.ts';

serve({
  end: DURATION,
  create: (s: FlowSettings) => new FlowEngine(s),
  change: () => {},
  frame: (sim) => {
    const frame = takeFrame(sim);
    const arrays = [frame.axial, frame.radial, frame.stream, frame.force, frame.pressure];
    return { frame, transfer: arrays.map((a) => a.buffer as ArrayBuffer) };
  },
});
