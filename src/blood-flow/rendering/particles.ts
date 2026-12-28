import { mulberry32 } from '../../shared/random.ts';
import { TOTAL, wall, type ArteryShape } from '../model/artery.ts';
import type { FlowFrame } from '../worker/protocol.ts';
import { sample } from './field.ts';

const COUNT = 520, TRAIL = 5;

export class Particles {
  readonly count = COUNT;
  readonly trail = TRAIL;
  readonly path = new Float32Array(COUNT * TRAIL * 2);
  private readonly random = mulberry32(7);
  private time = -1;
  private readonly shape: ArteryShape;

  constructor(shape: ArteryShape) {
    this.shape = shape;
    for (let k = 0; k < COUNT; k++) {
      const x = this.random() * TOTAL;
      this.place(k, x, (2 * this.random() - 1) * 0.98 * wall(shape, x).r);
    }
  }

  private place(k: number, x: number, y: number): void {
    for (let t = 0; t < TRAIL; t++) this.path.set([x, y], (k * TRAIL + t) * 2);
  }

  private enter(k: number): void {
    let y = 0;
    do y = (2 * this.random() - 1) * 0.98; while (this.random() > 1 - y * y);
    this.place(k, 0, y);
  }

  follow(frame: FlowFrame): void {
    if (this.time < 0 || frame.time < this.time) { this.time = frame.time; return; }
    const total = Math.min(1, frame.time - this.time);
    if (total <= 0) return;
    this.time = frame.time;
    const steps = Math.ceil(total / 0.025), dt = total / steps;
    const { path } = this;
    for (let k = 0; k < COUNT; k++) {
      const a = k * TRAIL * 2;
      let x = path[a], y = path[a + 1], inside = true;
      for (let s = 0; s < steps; s++) {
        const eta = Math.abs(y) / wall(this.shape, x).r;
        const mx = x + 0.5 * dt * sample(frame.axial, x, eta);
        const my = y + 0.5 * dt * Math.sign(y) * sample(frame.radial, x, eta);
        const middle = Math.min(1, Math.abs(my) / wall(this.shape, mx).r);
        x += dt * sample(frame.axial, mx, middle);
        y += dt * Math.sign(my) * sample(frame.radial, mx, middle);
        if (x > TOTAL || x < 0 || Math.abs(y) >= wall(this.shape, x).r) { inside = false; break; }
      }
      if (!inside) { this.enter(k); continue; }
      path.copyWithin(a + 2, a, a + (TRAIL - 1) * 2);
      path[a] = x;
      path[a + 1] = y;
    }
  }
}
