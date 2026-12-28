import { BandedSolver } from './banded.ts';
import { TOTAL, wall, type ArteryShape } from './artery.ts';

export interface FlowGrid { nx: number; nr: number }

export class FlowSolver {
  readonly nx: number;
  readonly nr: number;
  readonly dx: number;
  readonly de: number;
  readonly nu: number;
  readonly dt: number;
  readonly R: Float64Array;
  readonly slope: Float64Array;
  readonly psi: Float64Array;
  readonly omega: Float64Array;
  time = 0;
  private before: Float64Array;
  private now: Float64Array;
  private readonly stretch: Float64Array;
  private readonly solver: BandedSolver;
  private readonly rhs: Float64Array;
  private started = false;
  private readonly flow: (t: number) => number;

  constructor(shape: ArteryShape, reynolds: number, flow: (t: number) => number, grid: FlowGrid, peakFlow = 1, maxDt = Infinity) {
    const nx = this.nx = grid.nx, nr = this.nr = grid.nr;
    this.dx = TOTAL / nx;
    this.de = 1 / nr;
    this.nu = 2 / reynolds;
    this.flow = flow;
    this.R = new Float64Array(nx + 1);
    this.slope = new Float64Array(nx + 1);
    this.stretch = new Float64Array(nx + 1);
    for (let i = 0; i <= nx; i++) {
      const w = wall(shape, i * this.dx);
      this.R[i] = w.r;
      this.slope[i] = w.slope / w.r;
      this.stretch[i] = 2 * (w.slope / w.r) ** 2 - w.curve / w.r;
    }
    const n = (nx + 1) * (nr + 1);
    this.psi = new Float64Array(n);
    this.omega = new Float64Array(n);
    this.now = new Float64Array(n);
    this.before = new Float64Array(n);
    this.solver = new BandedSolver((nx + 1) * (nr - 1), nr);
    this.rhs = new Float64Array((nx + 1) * (nr - 1));
    this.buildPoisson();

    const Rmin = Math.min(...this.R);
    const cross = Math.max(...this.slope.map(Math.abs));
    const spread = 2 / this.dx ** 2 + (2 * (1 / Rmin ** 2 + cross ** 2)) / this.de ** 2;
    const viscous = 0.2 / (this.nu * spread);
    const convective = (0.35 * this.dx * Rmin ** 2) / (2.4 * peakFlow);
    this.dt = Math.min(viscous, convective, maxDt);
    this.start();
  }

  at(i: number, j: number): number { return i * (this.nr + 1) + j; }

  private start(): void {
    const q = this.flow(0);
    for (let i = 0; i <= this.nx; i++) for (let j = 0; j <= this.nr; j++) {
      const e = j * this.de;
      this.psi[this.at(i, j)] = q * (e * e - 0.5 * e ** 4);
      this.omega[this.at(i, j)] = (4 * q) / this.R[i] ** 4;
    }
    this.solveStream(0);
    this.wallVorticity();
  }

  private coefficients(i: number, j: number, sign: number) {
    const e = j * this.de, s = this.slope[i];
    const ends = i === 0 || i === this.nx;
    return {
      ends,
      along: ends ? 0 : 1 / this.dx ** 2,
      mixed: ends ? 0 : (-2 * e * s) / (4 * this.dx * this.de),
      radial: (1 / this.R[i] ** 2 + (e * s) ** 2) / this.de ** 2,
      drift: (e * this.stretch[i] + (sign / (e * this.R[i] ** 2))) / (2 * this.de),
    };
  }

  private buildPoisson(): void {
    const { nx, nr } = this;
    const row = (i: number, j: number) => i * (nr - 1) + j - 1;
    for (let i = 0; i <= nx; i++) for (let j = 1; j < nr; j++) {
      const c = this.coefficients(i, j, -1), r = row(i, j);
      const put = (ii: number, jj: number, v: number) => { if (v !== 0 && jj > 0 && jj < nr) this.solver.add(r, row(ii, jj), v); };
      put(i, j, -2 * c.along - 2 * c.radial);
      put(i, j + 1, c.radial + c.drift);
      put(i, j - 1, c.radial - c.drift);
      if (c.ends) continue;
      put(i + 1, j, c.along); put(i - 1, j, c.along);
      put(i + 1, j + 1, c.mixed); put(i - 1, j - 1, c.mixed);
      put(i + 1, j - 1, -c.mixed); put(i - 1, j + 1, -c.mixed);
    }
    this.solver.factor();
  }

  private solveStream(t: number): void {
    const { nx, nr, rhs, psi } = this;
    const top = this.flow(t) / 2;
    for (let i = 0; i <= nx; i++) {
      const R2 = this.R[i] ** 2;
      for (let j = 1; j < nr; j++) rhs[i * (nr - 1) + j - 1] = -((j * this.de) ** 2) * R2 * this.omega[this.at(i, j)];
      const c = this.coefficients(i, nr - 1, -1);
      rhs[i * (nr - 1) + nr - 2] -= (c.radial + c.drift) * top;
    }
    this.solver.solve(rhs);
    for (let i = 0; i <= nx; i++) {
      psi[this.at(i, 0)] = 0;
      psi[this.at(i, nr)] = top;
      for (let j = 1; j < nr; j++) psi[this.at(i, j)] = rhs[i * (nr - 1) + j - 1];
    }
  }

  private wallVorticity(): void {
    const { nr, psi } = this;
    for (let i = 0; i <= this.nx; i++) {
      const w = this.at(i, nr);
      const second = (-7 * psi[w] + 8 * psi[w - 1] - psi[w - 2]) / (2 * this.de ** 2);
      this.omega[w] = -(second * (1 / this.R[i] ** 2 + this.slope[i] ** 2)) / this.R[i] ** 2;
    }
  }

  private computeRate(out: Float64Array): void {
    const { nx, nr, omega: w, psi, nu } = this;
    const n = nr + 1;
    for (let i = 0; i <= nx; i++) {
      const R2 = this.R[i] ** 2;
      const a = i * n;
      if (i > 0) out[a] = nu * ((8 * (w[a + 1] - w[a])) / (this.de ** 2 * R2) + (i < nx ? (w[a + n] - 2 * w[a] + w[a - n]) / this.dx ** 2 : 0));
      else out[a] = (nu * 8 * (w[a + 1] - w[a])) / (this.de ** 2 * R2);
      const axial = (2 * psi[a + 1]) / (this.de ** 2 * R2);
      if (i === nx) out[a] -= (axial * (w[a] - w[a - n])) / this.dx;
      else if (i > 0) out[a] -= (axial * (w[a + n] - w[a - n])) / (2 * this.dx);
      for (let j = 1; j < nr; j++) {
        const c = a + j, k = this.coefficients(i, j, 3);
        const we = w[c + 1] - w[c - 1];
        let L = k.radial * (w[c + 1] - 2 * w[c] + w[c - 1]) + k.drift * we;
        const scale = 1 / (j * this.de * R2 * 2 * this.de);
        let advect = 0;
        if (!k.ends) {
          L += k.along * (w[c + n] - 2 * w[c] + w[c - n]) + k.mixed * (w[c + n + 1] - w[c - n + 1] - w[c + n - 1] + w[c - n - 1]);
          advect = (scale * ((psi[c + 1] - psi[c - 1]) * (w[c + n] - w[c - n]) - (psi[c + n] - psi[c - n]) * we)) / (2 * this.dx);
        } else if (i === nx) advect = (scale * (psi[c + 1] - psi[c - 1]) * (w[c] - w[c - n])) / this.dx;
        out[c] = nu * L - advect;
      }
    }
  }

  step(): void {
    const { nx, nr, omega } = this;
    [this.before, this.now] = [this.now, this.before];
    this.computeRate(this.now);
    if (!this.started) {
      this.before.set(this.now);
      this.started = true;
    }
    for (let i = 0; i <= nx; i++) for (let j = 0; j < nr; j++) {
      const c = this.at(i, j);
      omega[c] += this.dt * (1.5 * this.now[c] - 0.5 * this.before[c]);
    }
    this.time += this.dt;
    this.solveStream(this.time);
    this.wallVorticity();
    if (!Number.isFinite(omega[this.at(nx >> 1, nr)])) throw new Error(`The flow became unstable at t = ${this.time.toFixed(2)}. Reset, and lower the Reynolds number or the narrowing.`);
  }

  axialSpeed(i: number, j: number): number {
    const { psi, nr, de } = this;
    const c = this.at(i, j), R2 = this.R[i] ** 2;
    if (j === 0) return (32 * psi[c + 1] - 2 * psi[c + 2]) / (12 * de ** 2 * R2);
    if (j === nr) return 0;
    return (psi[c + 1] - psi[c - 1]) / (2 * de * j * de * R2);
  }

  radialSpeed(i: number, j: number): number {
    const { psi, nr, nx, de, dx } = this;
    if (j === 0 || j === nr || i === 0 || i === nx) return 0;
    const c = this.at(i, j), n = nr + 1, e = j * de;
    const along = (psi[c + n] - psi[c - n]) / (2 * dx), across = (psi[c + 1] - psi[c - 1]) / (2 * de);
    return -(along - e * this.slope[i] * across) / (e * this.R[i]);
  }

  wallShear(i: number): number { return this.nu * this.R[i] * this.omega[this.at(i, this.nr)]; }
}
