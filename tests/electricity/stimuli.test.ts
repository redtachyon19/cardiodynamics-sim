import { describe, expect, it } from 'vitest';
import { pulseOnsets, stimulusAmplitude } from '../../src/electricity/model/stimuli.ts';
import type { Stimulus } from '../../src/electricity/model/types.ts';

const s: Stimulus = { id: 'S', shape: { type: 'rect', x0: 0, y0: 0, x1: 1, y1: 1 }, amplitude: 1.5, start: 0.35, duration: 0.7, period: 10, count: 3 };

describe('stimulus schedule', () => {
  it('delivers amplitude × duration × count for any dt', () => {
    for (const dt of [0.1, 0.03, 0.007]) {
      let area = 0;
      for (let n = 0; n * dt < 40; n++) area += stimulusAmplitude(s, n * dt, dt) * dt;
      expect(area).toBeCloseTo(1.5 * 0.7 * 3, 9);
    }
  });
  it('is zero outside its windows', () => {
    expect(stimulusAmplitude(s, 0, 0.1)).toBe(0);
    expect(stimulusAmplitude(s, 0.5, 0.1)).toBeCloseTo(1.5);
    expect(stimulusAmplitude(s, 5, 0.1)).toBe(0);
    expect(stimulusAmplitude(s, 10.5, 0.1)).toBeCloseTo(1.5);
    expect(stimulusAmplitude(s, 30.5, 0.1)).toBe(0);
  });
  it('lists pulse onsets', () => expect(pulseOnsets(s, 15)).toEqual([0.35, 10.35]));
});
