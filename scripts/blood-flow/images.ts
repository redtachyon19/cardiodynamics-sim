import { mkdirSync } from 'node:fs';
import { FlowEngine } from '../../src/blood-flow/model/engine.ts';
import { wall } from '../../src/blood-flow/model/artery.ts';
import { EXPERIMENTS, type FlowSettings } from '../../src/blood-flow/model/experiments.ts';
import { paintArtery, speedRange } from '../../src/blood-flow/rendering/field.ts';
import { takeFrame } from '../../src/blood-flow/worker/frame.ts';
import { blank, montage, shrink, stroke, toRaster, writePng, type Raster } from '../lib/png.ts';

const root = new URL('../..', import.meta.url).pathname;
mkdirSync(`${root}docs/blood-flow/images`, { recursive: true });

function picture(e: FlowEngine, w: number, h: number, from: number, to: number, top: number): Raster {
  const rgba = blank(w, h);
  paintArtery(rgba, w, h, takeFrame(e), e.settings, top, { left: 0, middle: h / 2, scale: w / (to - from), from, to });
  const scale = w / (to - from);
  for (const s of [-1, 1]) stroke(rgba, w, h, Array.from({ length: 201 }, (_, i) => { const x = from + ((to - from) * i) / 200; return [(x - from) * scale, h / 2 + s * wall(e.settings, x).r * scale]; }));
  return toRaster(rgba, w, h);
}
const run = (settings: FlowSettings, time: number, e = new FlowEngine(settings)) => { while (e.time < time - 1e-9) e.advance(); return e; };

const settings = EXPERIMENTS.find((e) => e.id === 'pulsing')!.settings;
const engine = run(settings, 40);
const pulse: Raster[] = [45, 50, 55, 60].map((t) => shrink(picture(run(settings, t, engine), 1840, 400, 3, 13, speedRange(settings))));
const stack = pulse.map((p) => montage([p]));
const rgb = new Uint8Array(stack.reduce((n, p) => n + p.rgb.length, 0));
stack.reduce((at, p) => { rgb.set(p.rgb, at); return at + p.rgb.length; }, 0);
writePng(`${root}docs/blood-flow/images/pulse-frames.png`, { w: stack[0].w, h: stack.reduce((n, p) => n + p.h, 0), rgb });
