import { describe, expect, it } from 'vitest';
import { SimulationEngine } from '../../src/electricity/model/engine.ts';
import { planarRun, tissueReferenceError } from '../../scripts/electricity/studies.ts';
import { smallConfig, stripConfig } from './helpers.ts';
import { locate, sampledPosition } from '../../src/electricity/model/grid.ts';
import { planarVelocity } from '../../src/electricity/analysis/metrics.ts';
import cable from '../../results/electricity/cable_reference.json' with { type: 'json' };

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
  it('measures speed between sampled positions, so probe placement within a cell does not matter', () => {
    const e = new SimulationEngine(stripConfig(0.4, 0.01));
    e.runTo(30);
    const speed = (xa: number, xb: number) => {
      const [a, b] = [xa, xb].map((x) => ({ ...sampledPosition(e.grid, x, 0.8), t: e.firstActivation[locate(e.grid, x, 0.8)] }));
      return planarVelocity(a, b, { minDt: 0.1, maxDy: 0.1, uniform: true }).value!;
    };
    expect(speed(12.81, 38.79)).toBe(speed(13.19, 38.41));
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
