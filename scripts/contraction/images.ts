import { mkdirSync } from 'node:fs';
import { ContractionEngine } from '../../src/contraction/model/engine.ts';
import { CELLS, DEFAULTS, ELEMENTS, EXPERIMENTS, SIZE } from '../../src/contraction/model/experiments.ts';
import { paintSheet, placement } from '../../src/contraction/rendering/raster.ts';
import { blank, montage, shrink, stroke, toRaster, writePng, type Raster } from '../lib/png.ts';

const root = new URL('../..', import.meta.url).pathname;
const FRAMES = { together: [0, 6, 26, 40], wave: [8, 20, 32, 48], spiral: [200, 206, 212, 218] };
mkdirSync(`${root}docs/contraction/images`, { recursive: true });

function picture(e: ContractionEngine, w: number, h: number, margin: number): Raster {
  const rgba = blank(w, h), at = placement(w, h, SIZE, margin), N = ELEMENTS;
  paintSheet(rgba, w, h, e.sheet.x, ELEMENTS, { values: e.signal.u, cells: CELLS, range: [0, 1], map: 'ember' }, at);
  const node = (i: number, j: number) => { const q = 2 * (j * (N + 1) + i); return [at.left + e.sheet.x[q] * at.scale, at.bottom - e.sheet.x[q + 1] * at.scale]; };
  const side = [...Array(N + 1).keys()];
  stroke(rgba, w, h, [...side.map((i) => node(i, 0)), ...side.map((j) => node(N, j)), ...side.map((i) => node(N - i, N)), ...side.map((j) => node(0, N - j))]);
  return toRaster(rgba, w, h);
}

for (const { id } of EXPERIMENTS) {
  const e = new ContractionEngine({ ...DEFAULTS, experiment: id });
  const strip: Raster[] = [];
  while (e.time <= FRAMES[id].at(-1)!) {
    if (FRAMES[id].includes(e.time)) strip.push(shrink(picture(e, 560, 560, 0.08)));
    e.advance();
  }
  writePng(`${root}docs/contraction/images/${id}-frames.png`, montage(strip));
  console.log(id);
}
