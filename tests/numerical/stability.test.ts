import { describe, expect, it } from 'vitest';
import { SimulationEngine, NumericalError } from '../../src/simulation/engine.ts';
import { chooseTimestep, REACTION_DT_CAP } from '../../src/simulation/integrator.ts';
import { LIMITS } from '../../src/simulation/validate.ts';
import { smallConfig } from '../helpers.ts';

describe('timestep policy', () => {
  it('lowers dt for finer grids and stronger coupling', () => {
    const dt = (nx: number, D: number) =>
      new SimulationEngine(smallConfig({ grid: { nx, ny: nx / 2 }, D, time: { maxDt: 0.02, sampleInterval: 0.1, tEnd: 10 } })).policy;
    expect(dt(32, 1).limitedBy).toBe('requested');
    expect(dt(64, 1)).toMatchObject({ limitedBy: 'diffusion' });
    expect(dt(64, 1).dt).toBeLessThanOrEqual(0.008 + 1e-12); // 0.8 h² / 4D at h = 0.2
    expect(dt(128, 1).dt).toBeLessThan(dt(64, 1).dt);
    expect(dt(64, 4).dt).toBeLessThan(dt(64, 1).dt);
  });
  it('lands on sample times exactly and copes with no diffusion', () => {
    const p = chooseTimestep(0.007, 0, 0.1);
    expect(p.diffusionLimit).toBe(Infinity);
    expect(p.dt * p.stepsPerSample).toBeCloseTo(0.1, 14);
    expect(p.dt).toBeLessThanOrEqual(0.007);
  });
});

describe('stability at the maximum permitted timestep', () => {
  // Every corner of the accepted (k, a, epsilon0, mu1, mu2) box at the largest
  // permitted stimulus, with and without diffusion at its own limit.
  const corner = (bits: number) => {
    const pick = (r: readonly [number, number], b: number) => r[(bits >> b) & 1];
    return { name: 'aliev-panfilov' as const, k: pick(LIMITS.k, 0), a: pick(LIMITS.a, 1),
      epsilon0: pick(LIMITS.epsilon0, 2), mu1: pick(LIMITS.mu1, 3), mu2: pick(LIMITS.mu2, 4) };
  };
  it.each([0, 1, 4])('stays finite and non-oscillating with D = %d', (D) => {
    for (let bits = 0; bits < 32; bits++) {
      const cfg = smallConfig({
        model: corner(bits), D, grid: { nx: 32, ny: 16 },
        stimuli: [{ ...smallConfig().stimuli[0], amplitude: LIMITS.amplitude[1], duration: LIMITS.duration[1] }],
        time: { maxDt: REACTION_DT_CAP, sampleInterval: 0.1, tEnd: 60 },
      });
      const e = new SimulationEngine(cfg);
      expect(() => e.runTo(40), JSON.stringify(cfg.model)).not.toThrow();
      expect(Math.min(...e.u)).toBeGreaterThan(-1e-6);
    }
  });
  it('stops with an explanation instead of clamping when the state runs away', () => {
    const e = new SimulationEngine(smallConfig());
    e.u[40] = 50;
    expect(() => e.step(5)).toThrow(NumericalError);
    expect(e.failed).toMatch(/Reset the run/);
    expect(() => e.step()).toThrow(NumericalError);
  });
});
