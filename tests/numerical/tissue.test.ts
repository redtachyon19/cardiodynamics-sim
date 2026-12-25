import { describe, expect, it } from 'vitest';
import { SimulationEngine } from '../../src/simulation/engine.ts';
import { planarRun, tissueReferenceError } from '../../scripts/lib/studies.ts';
import { smallConfig } from '../helpers.ts';
import cable from '../../examples/results/cable_reference.json' with { type: 'json' };

describe('reaction-diffusion', () => {
  it('stays exactly at rest without stimulation', () => {
    const e = new SimulationEngine(smallConfig({ stimuli: [] }));
    e.runTo(50);
    expect(Math.max(...e.u.map(Math.abs), ...e.v.map(Math.abs))).toBe(0);
    expect(e.probeActivation('A')).toBeNull();
    expect(e.leadValue()).toBe(0);
  });
  it('converges to the independent sparse-matrix reference (obstacle + slow block)', () => {
    const e = [0.01, 0.005].map(tissueReferenceError);
    expect(e[1].u).toBeLessThan(0.02);
    expect(Math.log2(e[0].u / e[1].u)).toBeGreaterThan(0.85);
  });
  it('conducts a planar wave whose speed and APD match the refined cable reference', () => {
    const r = planarRun(0.2, 0.005);
    expect(r.tB).toBeGreaterThan(r.tA);
    expect(Math.abs(r.cv / cable.extrapolated.cv - 1)).toBeLessThan(0.01);
    expect(Math.abs(r.apd90 / cable.extrapolated.apd90 - 1)).toBeLessThan(0.01);
    expect(r.finalExcited).toBe(0);
  });
  it('changes speed by less than 1% between the two finest practical grids', () => {
    const a = planarRun(0.4, 0.005), b = planarRun(0.2, 0.005);
    expect(Math.abs(a.cv / b.cv - 1)).toBeLessThan(0.01);
    expect(Math.abs(a.apd90 / b.apd90 - 1)).toBeLessThan(0.01);
  });
  it('cannot activate a disconnected component', () => {
    const e = new SimulationEngine(smallConfig({
      regions: [{ id: 'w', kind: 'insulator', shape: { type: 'rect', x0: 6, y0: 0, x1: 6.8, y1: 6.4 } }],
    }));
    e.runTo(40);
    expect(e.probeActivation('A')).not.toBeNull();
    expect(e.probeActivation('B')).toBeNull();
    expect(e.firstActivation[31]).toBeNaN();
  });
  it('handles D = 0: only stimulated cells respond', () => {
    const e = new SimulationEngine(smallConfig({ D: 0 }));
    expect(e.policy.diffusionLimit).toBe(Infinity);
    e.runTo(10);
    expect(e.activatedFraction()).toBeCloseTo(5 / 32, 10);
  });
});
