import { checkSettings, flowRate, GRID, MEASURE, type FlowSettings } from './experiments.ts';
import { axisPressure, reversedLength } from './measure.ts';
import { FlowSolver, type FlowGrid } from './solver.ts';

export const INTERVAL = 0.05;

export interface Sample {
  time: number;
  flow: number;
  topSpeed: number;
  pressureDrop: number;
  wallForce: number;
  reversed: number;
}

export class FlowEngine {
  readonly settings: FlowSettings;
  readonly solver: FlowSolver;
  readonly samples: Sample[] = [];
  readonly force: Float64Array;
  pressure: Float64Array;
  private count = 0;
  private readonly axisBefore: Float64Array;

  constructor(settings: FlowSettings, grid: FlowGrid = GRID) {
    checkSettings(settings);
    this.settings = { ...settings };
    this.solver = new FlowSolver(settings, settings.reynolds, (t) => flowRate(settings, t), grid, 1 + settings.pulse, INTERVAL);
    this.axisBefore = new Float64Array(grid.nx + 1);
    this.force = new Float64Array(grid.nx + 1);
    this.pressure = new Float64Array(grid.nx + 1);
    this.measure(false);
  }

  get time(): number { return this.count * INTERVAL; }

  advance(): Sample {
    this.count++;
    const s = this.solver;
    while (s.time + s.dt / 2 < this.time) {
      for (let i = 0; i <= s.nx; i++) this.axisBefore[i] = s.axialSpeed(i, 0);
      s.step();
    }
    return this.measure(true);
  }

  private measure(moving: boolean): Sample {
    const s = this.solver;
    const healthyForce = 4 * s.nu, healthySlope = 8 * s.nu;
    this.pressure = axisPressure(s, moving ? (i) => (s.axialSpeed(i, 0) - this.axisBefore[i]) / s.dt : undefined);
    let topSpeed = 0, wallForce = 0;
    for (let i = 0; i <= s.nx; i++) {
      this.force[i] = s.wallShear(i) / healthyForce;
      wallForce = Math.max(wallForce, Math.abs(this.force[i]));
      for (let j = 0; j < s.nr; j++) topSpeed = Math.max(topSpeed, s.axialSpeed(i, j));
    }
    const [a, b] = MEASURE.map((x) => this.pressure[Math.round(x / s.dx)]);
    const sample = {
      time: this.time, flow: flowRate(this.settings, s.time), topSpeed, wallForce,
      pressureDrop: (a - b) / (healthySlope * (MEASURE[1] - MEASURE[0])), reversed: reversedLength(s),
    };
    this.samples.push(sample);
    return sample;
  }
}
