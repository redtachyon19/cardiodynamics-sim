import { readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { FlowEngine } from '../src/blood-flow/model/engine.ts';
import { wall } from '../src/blood-flow/model/artery.ts';
import { DEFAULTS as SEVERE } from '../src/blood-flow/model/experiments.ts';
import { paintArtery, sample, speedRange } from '../src/blood-flow/rendering/field.ts';
import { takeFrame } from '../src/blood-flow/worker/frame.ts';
import { ContractionEngine } from '../src/contraction/model/engine.ts';
import { CELLS, DEFAULTS, ELEMENTS as N, SIZE } from '../src/contraction/model/experiments.ts';
import { paintSheet, placement } from '../src/contraction/rendering/raster.ts';
import { SimulationEngine } from '../src/electricity/model/engine.ts';
import { presetById } from '../src/electricity/model/presets/index.ts';
import { contourSegments } from '../src/electricity/rendering/contours.ts';
import { COLD, HATCH, INK, PAGE } from '../src/shared/theme.ts';
import { blank, rasterField, toRaster, writePng, type Raster } from './lib/png.ts';

const folder = new URL('../public/home/', import.meta.url).pathname;

function embed(r: Raster): string {
  const path = `${tmpdir()}/home-${process.pid}.png`;
  writePng(path, r);
  const data = readFileSync(path).toString('base64');
  rmSync(path);
  return `data:image/png;base64,${data}`;
}
const save = (name: string, w: number, h: number, body: string) =>
  writeFileSync(`${folder}${name}.svg`, `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" fill="none" stroke="${INK}" stroke-linejoin="round">${body}</svg>\n`);
const line = (points: number[][]) => `M${points.map((p) => p.map((q) => q.toFixed(1)).join(' ')).join('L')}`;

const spiral = new SimulationEngine(presetById('spiral'));
spiral.runTo(206);
const seg = contourSegments(spiral.grid, spiral.u, 0.5), k = 430 / (spiral.grid.nx * spiral.grid.h);
let front = '';
for (let q = 0; q < seg.length; q += 4) front += line([[seg[q] * k, 430 - seg[q + 1] * k], [seg[q + 2] * k, 430 - seg[q + 3] * k]]);
save('electricity', 430, 430, `<image href="${embed(rasterField(spiral, 860))}" width="430" height="430"/><path d="${front}" stroke-width="2" stroke-linecap="round"/><rect x="1" y="1" width="428" height="428" stroke-width="2"/>`);

const muscle = new ContractionEngine({ ...DEFAULTS });
while (muscle.time < 86) muscle.advance();
const place = placement(370, 370, SIZE, 0.065), big = placement(740, 740, SIZE, 0.065);
const rgba = blank(740, 740);
paintSheet(rgba, 740, 740, muscle.sheet.x, N, { values: muscle.signal.u, cells: CELLS, range: [0, 1], map: 'ember' }, big);
const node = (i: number, j: number) => { const q = 2 * (j * (N + 1) + i); return [place.left + muscle.sheet.x[q] * place.scale, place.bottom - muscle.sheet.x[q + 1] * place.scale]; };
const all = [...Array(N + 1).keys()];
const outline = [...all.map((i) => node(i, 0)), ...all.map((j) => node(N, j)), ...all.map((i) => node(N - i, N)), ...all.map((j) => node(0, N - j))];
const side = SIZE * place.scale;
save('contraction', 370, 370, `<image href="${embed(toRaster(rgba, 740, 740))}" width="370" height="370"/>`
  + `<path d="${[3, 6, 9, 12, 15, 18, 21].map((j) => line(all.map((i) => node(i, j)))).join('')}" opacity=".5" stroke-dasharray="12 8"/>`
  + `<path d="${line(outline)}Z" stroke-width="2"/><rect x="${place.left}" y="${place.bottom - side}" width="${side}" height="${side}" stroke="${COLD}" stroke-width="1.4" stroke-dasharray="7 5"/>`);

const flow = new FlowEngine(SEVERE);
while (flow.time < 30 - 1e-9) flow.advance();
const frame = takeFrame(flow), top = speedRange(SEVERE), from = 3.8, to = 9.1, scale = 480 / (to - from), middle = scale + 22, h = 2 * middle;
const art = blank(960, Math.round(2 * h));
paintArtery(art, 960, Math.round(2 * h), frame, SEVERE, top, { left: 0, middle: 2 * middle, scale: 2 * scale, from, to });
const X = (x: number) => (x - from) * scale;
const edge = (s: number) => line(Array.from({ length: 121 }, (_, i) => { const x = from + ((to - from) * i) / 120; return [X(x), middle + s * wall(SEVERE, x).r * scale]; }));
const profile = (x: number) => { const R = wall(SEVERE, x).r; return `${line([[X(x), middle - R * scale], [X(x), middle + R * scale]])}${line(Array.from({ length: 61 }, (_, i) => { const e = i / 30 - 1; return [X(x) + sample(frame.axial, x, Math.abs(e)) * (0.6 / top) * scale, middle + e * R * scale]; }))}`; };
save('blood-flow', 480, Math.round(h), `<defs><pattern id="h" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><path d="M0 0V7" stroke="${HATCH}"/></pattern></defs>`
  + `<image href="${embed(toRaster(art, 960, Math.round(2 * h)))}" width="480" height="${h}"/>`
  + [-1, 1].map((s) => `<path d="${edge(s)}L480 ${middle + s * middle}L0 ${middle + s * middle}Z" fill="${PAGE}" stroke="none"/><path d="${edge(s)}L480 ${middle + s * middle}L0 ${middle + s * middle}Z" fill="url(#h)" stroke="none"/><path d="${edge(s)}" stroke-width="2"/>`).join('')
  + `<path d="${[4.5, 6, 7.3, 8.4].map(profile).join('')}" stroke-width="1.6"/>`);
console.log('public/home');
