import { describe, expect, it } from 'vitest';
import { SimulationEngine } from '../../src/electricity/model/engine.ts';
import { exportConfig, parseConfig } from '../../src/electricity/analysis/export.ts';
import { PRESETS } from '../../src/electricity/model/presets/index.ts';
import { maxAbsDiff, smallConfig } from './helpers.ts';

describe('engine lifecycle and reproducibility', () => {
  it('gives identical results for any batching of the same steps', () => {
    const [a, b, c] = [0, 0, 0].map(() => new SimulationEngine(smallConfig()));
    a.step(1200);
    for (let i = 0; i < 1200; i++) b.step();
    for (const n of [7, 393, 1, 799]) c.step(n);
    expect(maxAbsDiff(a.u, b.u)).toBe(0);
    expect(maxAbsDiff(a.v, c.v)).toBe(0);
    expect([...a.traces.column(1)]).toEqual([...c.traces.column(1)]);
    expect(a.time).toBe(1200 * a.dt);
  });
  it('starts from a clean state', () => {
    const e = new SimulationEngine(smallConfig());
    expect(e.time).toBe(0);
    expect(e.traces.length).toBe(1);
    expect(e.firstActivation.every(Number.isNaN)).toBe(true);
  });
  it('round-trips a configuration through JSON export', () => {
    for (const p of PRESETS) {
      const text = exportConfig(p);
      expect(parseConfig(text)).toEqual(p);
    }
    const p = smallConfig();
    const a = new SimulationEngine(p), b = new SimulationEngine(parseConfig(exportConfig(p)));
    a.step(400); b.step(400);
    expect(maxAbsDiff(a.u, b.u)).toBe(0);
    expect(() => parseConfig('{')).toThrow(/JSON/);
    expect(() => parseConfig('{"schema":"x"}')).toThrow(/schema/);
  });
  it('records an added stimulus as an event and rejects impossible ones', () => {
    const e = new SimulationEngine(smallConfig({ stimuli: [] }));
    e.runTo(2);
    const shape = { type: 'ellipse' as const, cx: 6, cy: 3, rx: 1.5, ry: 1.5 };
    expect(() => e.addStimulus({ id: 'X', shape, amplitude: 1.2, start: 1, duration: 1 })).toThrow(/past/);
    e.addStimulus({ id: 'X1', shape, amplitude: 1.2, start: e.time, duration: 1 });
    expect(e.events.at(-1)).toMatchObject({ kind: 'stimulus', t: e.time });
    e.runTo(12);
    expect(e.probeActivation('A')).not.toBeNull();
  });
  it('blanks only the trace of a probe that moved', () => {
    const e = new SimulationEngine(smallConfig());
    e.runTo(3);
    e.setProbes([{ id: 'A', x: 4, y: 3 }, { id: 'B', x: 11, y: 3 }]);
    expect(e.traces.column(3).every(Number.isNaN)).toBe(true);
    expect(e.traces.column(5).some(Number.isNaN)).toBe(false);
    expect(() => e.setProbes([{ id: 'A', x: 99, y: 0 }])).toThrow(/tissue/);
  });
});
