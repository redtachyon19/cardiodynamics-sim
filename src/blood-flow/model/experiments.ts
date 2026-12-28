export interface FlowSettings {
  experiment: ExperimentId;
  narrowing: number;
  length: number;
  reynolds: number;
  pulse: number;
  beat: number;
}
export type ExperimentId = 'healthy' | 'mild' | 'severe' | 'pulsing';

export const DURATION = 120;
export const GRID = { nx: 260, nr: 24 };
export const MEASURE = [2, 16] as const;

export const LIMITS = { narrowing: [0, 0.5], length: [2, 6], reynolds: [100, 300], pulse: [0, 0.8], beat: [10, 40] } as const;

const BASE = { length: 4, reynolds: 200, pulse: 0, beat: 20 };
export const EXPERIMENTS: { id: ExperimentId; name: string; summary: string; settings: FlowSettings }[] = [
  { id: 'healthy', name: 'Healthy artery', summary: 'A straight tube. Blood is fastest in the middle and still at the wall.', settings: { ...BASE, experiment: 'healthy', narrowing: 0 } },
  { id: 'mild', name: 'Mild narrowing', summary: 'The artery loses 30% of its width. Blood speeds up in the gap and rubs harder on the wall.', settings: { ...BASE, experiment: 'mild', narrowing: 0.3 } },
  { id: 'severe', name: 'Severe narrowing', summary: 'Half the width is gone. A jet shoots through, and blood near the wall behind it runs backwards.', settings: { ...BASE, experiment: 'severe', narrowing: 0.5 } },
  { id: 'pulsing', name: 'Pulsing flow', summary: 'The same severe narrowing, but the flow rises and falls with every beat. The backward zone grows and shrinks.', settings: { ...BASE, experiment: 'pulsing', narrowing: 0.5, pulse: 0.6 } },
];
export const DEFAULTS = EXPERIMENTS[2].settings;

export function checkSettings(s: FlowSettings): void {
  for (const key of Object.keys(LIMITS) as (keyof typeof LIMITS)[]) {
    const [lo, hi] = LIMITS[key];
    if (!(s[key] >= lo && s[key] <= hi)) throw new RangeError(`${key} must be between ${lo} and ${hi}.`);
  }
}

export const flowRate = (s: FlowSettings, t: number): number => 1 + s.pulse * Math.sin((2 * Math.PI * t) / s.beat);
export const womersley = (s: FlowSettings): number => Math.sqrt((Math.PI * s.reynolds) / s.beat);
