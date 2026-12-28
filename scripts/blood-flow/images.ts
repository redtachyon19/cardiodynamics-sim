import { mkdirSync } from 'node:fs';
import { FlowEngine } from '../../src/blood-flow/model/engine.ts';
import { EXPERIMENTS, type FlowSettings } from '../../src/blood-flow/model/experiments.ts';
import { paintArtery, speedRange } from '../../src/blood-flow/rendering/field.ts';
import { takeFrame } from '../../src/blood-flow/worker/frame.ts';
import { montage, shrink, writePng, type Raster } from '../lib/png.ts';

const root = new URL('../..', import.meta.url).pathname;
for (const folder of ['public/blood-flow', 'docs/blood-flow/images']) mkdirSync(root + folder, { recursive: true });

function picture(e: FlowEngine, w: number, h: number, from: number, to: number, top: number): Raster {
  const rgba = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < rgba.length; i += 4) rgba.set([11, 16, 24, 255], i);
  paintArtery(rgba, w, h, takeFrame(e), e.settings, top, { left: 0, middle: h / 2, scale: w / (to - from), from, to });
  return { w, h, rgb: Uint8Array.from({ length: w * h * 3 }, (_, i) => rgba[Math.floor(i / 3) * 4 + (i % 3)]) };
}
const run = (settings: FlowSettings, time: number, e = new FlowEngine(settings)) => { while (e.time < time - 1e-9) e.advance(); return e; };

const pulse: Raster[] = [];
for (const { id, settings } of EXPERIMENTS) {
  const e = run(settings, id === 'pulsing' ? 40 : 30);
  if (id === 'pulsing') for (const t of [45, 50, 55, 60]) { run(settings, t, e); pulse.push(shrink(picture(e, 1840, 400, 3, 13, speedRange(settings)))); }
  writePng(`${root}public/blood-flow/${id}.png`, shrink(shrink(picture(e, 640, 640, 4.6, 7.4, speedRange(settings)))));
  if (id === 'severe') writePng(`${root}public/home/blood-flow.png`, shrink(picture(e, 1920, 1200, 4.2, 7.8, 5.2)));
  console.log(id);
}
const stack = pulse.map((p) => montage([p]));
const rgb = new Uint8Array(stack.reduce((n, p) => n + p.rgb.length, 0));
stack.reduce((at, p) => { rgb.set(p.rgb, at); return at + p.rgb.length; }, 0);
writePng(`${root}docs/blood-flow/images/pulse-frames.png`, { w: stack[0].w, h: stack.reduce((n, p) => n + p.h, 0), rgb });
