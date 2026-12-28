import { describe, expect, it } from 'vitest';
import { findProblems } from '../../src/electricity/model/validate.ts';
import { PRESETS } from '../../src/electricity/model/presets/index.ts';
import { smallConfig } from './helpers.ts';

const bad = (o: object) => findProblems({ ...smallConfig(), ...o });

describe('configuration validation', () => {
  it('accepts every preset', () => PRESETS.forEach((p) => expect(findProblems(p), p.id).toEqual([])));
  it('rejects unusable input with an explanation', () => {
    expect(findProblems(null)[0]).toMatch(/not an object/);
    expect(findProblems({})).not.toEqual([]);
    expect(bad({ D: -1 })[0]).toMatch(/D = -1/);
    expect(bad({ D: NaN })[0]).toMatch(/finite/);
    expect(bad({ model: { ...smallConfig().model, mu2: 0 } })[0]).toMatch(/mu2/);
    expect(bad({ grid: { nx: 32, ny: 20 } })[0]).toMatch(/square/);
    expect(bad({ grid: { nx: 32.5, ny: 16 } }).join()).toMatch(/integer/);
    expect(bad({ probes: [{ id: 'A', x: 99, y: 1 }] })[0]).toMatch(/outside/);
    expect(bad({ regions: [{ id: 'o', kind: 'insulator', shape: { type: 'rect', x0: 0, y0: 0, x1: 99, y1: 99 } }], probes: [] })[0]).toMatch(/no tissue/);
    expect(bad({ regions: [{ id: 'o', kind: 'insulator', shape: { type: 'ellipse', cx: 3, cy: 3, rx: 1, ry: 1 } }] })[0]).toMatch(/non-conducting/);
    expect(bad({ stimuli: [{ ...smallConfig().stimuli[0], duration: 0 }] })[0]).toMatch(/duration/);
    expect(bad({ stimuli: [{ ...smallConfig().stimuli[0], amplitude: 500 }] })[0]).toMatch(/amplitude/);
    expect(bad({ stimuli: [{ ...smallConfig().stimuli[0], count: 2, period: 0.5 }] })[0]).toMatch(/period/);
  });
});
