import { mkdirSync } from 'node:fs';
import { ContractionEngine } from '../../src/contraction/model/engine.ts';
import { CELLS, DEFAULTS, ELEMENTS, EXPERIMENTS, SIZE } from '../../src/contraction/model/experiments.ts';
import { paintSheet, placement } from '../../src/contraction/rendering/raster.ts';
import { montage, shrink, writePng, type Raster } from '../lib/png.ts';

const root = new URL('../..', import.meta.url).pathname;
const FRAMES = { together: [0, 6, 26, 40], wave: [8, 20, 32, 48], spiral: [200, 206, 212, 218] };
const THUMB = { together: 26, wave: 20, spiral: 206 };
mkdirSync(`${root}public/contraction`, { recursive: true });

function picture(e: ContractionEngine, w: number, h: number, margin: number): Raster {
  const rgba = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < rgba.length; i += 4) rgba.set([11, 16, 24, 255], i);
  paintSheet(rgba, w, h, e.sheet.x, ELEMENTS, { values: e.signal.u, cells: CELLS, range: [0, 1], map: 'mako' }, placement(w, h, SIZE, margin));
  return { w, h, rgb: Uint8Array.from({ length: w * h * 3 }, (_, i) => rgba[Math.floor(i / 3) * 4 + (i % 3)]) };
}

for (const { id } of EXPERIMENTS) {
  const e = new ContractionEngine({ ...DEFAULTS, experiment: id });
  const strip: Raster[] = [];
  while (e.time <= FRAMES[id].at(-1)!) {
    if (FRAMES[id].includes(e.time)) strip.push(shrink(picture(e, 560, 560, 0.08)));
    if (e.time === THUMB[id]) writePng(`${root}public/contraction/${id}.png`, shrink(shrink(picture(e, 640, 640, 0.02))));
    e.advance();
  }
  writePng(`${root}docs/contraction/images/${id}-frames.png`, montage(strip));
  console.log(id);
}

const card = new ContractionEngine({ ...DEFAULTS, strength: 1.4, fibreAngle: 40 });
while (card.time < 24) card.advance();
writePng(`${root}public/home/contraction.png`, shrink(picture(card, 1920, 1200, 0.1)));
