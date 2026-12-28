import { describe, expect, it } from 'vitest';
import { SimulationEngine } from '../../src/electricity/model/engine.ts';
import { leadSignal, leadSignalEdgeForm, leadWeights } from '../../src/electricity/analysis/lead.ts';
import { applyDiffusion } from '../../src/electricity/model/diffusion.ts';
import { maxAbsDiff, smallConfig } from './helpers.ts';

const cfg = smallConfig({ regions: [
  { id: 's', kind: 'coupling', D: 0.3, shape: { type: 'rect', x0: 6, y0: 0, x1: 9, y1: 3 } },
  { id: 'o', kind: 'insulator', shape: { type: 'ellipse', cx: 7, cy: 5, rx: 1, ry: 1 } },
] });
const at = (t: number) => { const e = new SimulationEngine(cfg); e.runTo(t); return e; };

describe('virtual lead', () => {
  it('is zero for a uniform field', () => {
    const e = at(0);
    e.u.forEach((_, c) => { e.u[c] = 0.8 * e.tissue.mask[c]; });
    expect(e.leadValue()).toBe(0);
  });
  it('is zero for coincident electrodes and antisymmetric under exchange', () => {
    const e = at(4);
    const s = e.leadValue();
    expect(Math.abs(s)).toBeGreaterThan(0.01);
    const { a, b } = e.lead;
    e.setLead({ a: b, b: a });
    expect(e.leadValue()).toBeCloseTo(-s, 14);
    e.setLead({ a, b: a });
    expect(e.leadValue()).toBe(0);
  });
  it('agrees with the symmetric edge form', () => {
    const e = at(4);
    const w = leadWeights(e.grid, e.tissue.mask, e.lead);
    const L = new Float64Array(e.grid.n);
    applyDiffusion(e.grid, e.conductance, e.u, L);
    expect(leadSignal(e.grid, w, L)).toBeCloseTo(leadSignalEdgeForm(e.grid, e.conductance, w, e.u), 12);
  });
  it('depends on electrode position but never feeds back into the tissue', () => {
    const e = at(3), f = at(3);
    const before = f.leadValue();
    f.setLead({ a: { x: 3, y: 1, z: 2 }, b: { x: 10, y: 6, z: 2 } });
    expect(f.leadValue()).not.toBeCloseTo(before, 4);
    e.runTo(8); f.runTo(8);
    expect(maxAbsDiff(e.u, f.u)).toBe(0);
  });
  it('is sampled from the state at the recorded time', () => {
    const e = at(4);
    const row = e.traces.length - 1;
    expect(e.traces.column(0)[row]).toBe(e.time);
    expect(e.traces.column(1)[row]).toBe(e.leadValue());
  });
});
