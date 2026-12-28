import { determinant, energy, stress, tangent, type Mat2 } from './material.ts';

export type Support = 'free' | 'left' | 'ends';

export interface SolveReport { iterations: number; residual: number; converged: boolean }

const G = 0.5 / Math.sqrt(3);
const GAUSS: [number, number][] = [[0.5 - G, 0.5 - G], [0.5 + G, 0.5 - G], [0.5 + G, 0.5 + G], [0.5 - G, 0.5 + G]];

export class Sheet {
  readonly n: number;
  readonly h: number;
  readonly size: number;
  readonly support: Support;
  readonly nodes: number;
  readonly x: Float64Array;
  readonly rest: Float64Array;
  readonly tension: Float64Array;
  private readonly held: Uint8Array;
  private readonly gradient: Float64Array;
  private readonly band: number;
  private readonly matrix: Float64Array;
  private readonly step: Float64Array;
  private readonly trial: Float64Array;
  private readonly shape: Float64Array[];
  private fx = 1;
  private fy = 0;

  constructor(n: number, size: number, support: Support, fibreAngle: number) {
    if (n < 2 || n % 2) throw new RangeError('The sheet needs an even number of elements per side.');
    this.n = n;
    this.size = size;
    this.support = support;
    this.h = size / n;
    this.nodes = (n + 1) ** 2;
    const dof = 2 * this.nodes;
    this.rest = new Float64Array(dof);
    for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) {
      this.rest[2 * this.node(i, j)] = i * this.h;
      this.rest[2 * this.node(i, j) + 1] = j * this.h;
    }
    this.x = Float64Array.from(this.rest);
    this.tension = new Float64Array(n * n);
    this.gradient = new Float64Array(dof);
    this.step = new Float64Array(dof);
    this.trial = new Float64Array(dof);
    this.band = 2 * (n + 2) + 2;
    this.matrix = new Float64Array(dof * this.band);
    this.held = new Uint8Array(dof);
    for (let j = 0; j <= n; j++) {
      if (support !== 'free') this.hold(this.node(0, j));
      if (support === 'ends') this.hold(this.node(n, j));
    }
    if (support === 'free') {
      this.hold(this.node(n / 2, n / 2));
      this.held[2 * this.node(n, n / 2) + 1] = 1;
    }
    this.shape = GAUSS.map(([a, b]) => Float64Array.from([
      -(1 - b), -(1 - a), 1 - b, -a, b, a, -b, 1 - a,
    ], (d) => d / this.h));
    this.setFibreAngle(fibreAngle);
  }

  node(i: number, j: number): number { return j * (this.n + 1) + i; }

  private hold(node: number): void { this.held[2 * node] = this.held[2 * node + 1] = 1; }

  setFibreAngle(degrees: number): void {
    this.fx = Math.cos((degrees * Math.PI) / 180);
    this.fy = Math.sin((degrees * Math.PI) / 180);
  }

  private corners(e: number): [number, number, number, number] {
    const a = this.node(e % this.n, Math.floor(e / this.n));
    return [a, a + 1, a + this.n + 2, a + this.n + 1];
  }

  private deformation(x: Float64Array, c: number[], B: Float64Array, F: Mat2): void {
    F[0] = F[1] = F[2] = F[3] = 0;
    for (let q = 0; q < 4; q++) {
      const X = x[2 * c[q]], Y = x[2 * c[q] + 1];
      F[0] += X * B[2 * q]; F[1] += X * B[2 * q + 1];
      F[2] += Y * B[2 * q]; F[3] += Y * B[2 * q + 1];
    }
  }

  totalEnergy(x: Float64Array = this.x): number {
    const F: Mat2 = [0, 0, 0, 0];
    const w = (this.h * this.h) / 4;
    let sum = 0;
    for (let e = 0; e < this.tension.length; e++) {
      const c = this.corners(e);
      for (const B of this.shape) {
        this.deformation(x, c, B, F);
        if (determinant(F) <= 0) return Infinity;
        sum += w * energy(F, this.tension[e], this.fx, this.fy);
      }
    }
    return sum;
  }

  private assemble(withMatrix: boolean): void {
    const { gradient: g, matrix: A, band, x } = this;
    g.fill(0);
    if (withMatrix) A.fill(0);
    const F: Mat2 = [0, 0, 0, 0], P: Mat2 = [0, 0, 0, 0];
    const C = new Float64Array(16);
    const w = (this.h * this.h) / 4;
    for (let e = 0; e < this.tension.length; e++) {
      const c = this.corners(e);
      const T = this.tension[e];
      for (const B of this.shape) {
        this.deformation(x, c, B, F);
        stress(F, T, this.fx, this.fy, P);
        for (let q = 0; q < 4; q++) {
          g[2 * c[q]] += w * (P[0] * B[2 * q] + P[1] * B[2 * q + 1]);
          g[2 * c[q] + 1] += w * (P[2] * B[2 * q] + P[3] * B[2 * q + 1]);
        }
        if (!withMatrix) continue;
        tangent(F, T, this.fx, this.fy, C);
        for (let q = 0; q < 4; q++) for (let a = 0; a < 2; a++) {
          const row = 2 * c[q] + a;
          for (let r = 0; r < 4; r++) for (let b = 0; b < 2; b++) {
            const col = 2 * c[r] + b;
            if (col > row) continue;
            const o = 8 * a + 2 * b;
            A[row * band + col - row + band - 1] += w * (
              B[2 * q] * (C[o] * B[2 * r] + C[o + 1] * B[2 * r + 1]) +
              B[2 * q + 1] * (C[o + 4] * B[2 * r] + C[o + 5] * B[2 * r + 1]));
          }
        }
      }
    }
  }

  private freeResidual(): number {
    let m = 0;
    for (let i = 0; i < this.gradient.length; i++) if (!this.held[i]) m = Math.max(m, Math.abs(this.gradient[i]));
    return m / this.h;
  }

  private newtonStep(shift: number): boolean {
    const { matrix: A, band, held, gradient: g, step: d } = this;
    const n = g.length, D = band - 1;
    for (let i = 0; i < n; i++) {
      const from = Math.max(0, i - D);
      for (let j = from; j <= i; j++) if (held[i] || held[j]) A[i * band + j - i + D] = i === j ? 1 : 0;
      if (!held[i]) A[i * band + D] += shift;
      d[i] = held[i] ? 0 : -g[i];
    }
    for (let i = 0; i < n; i++) {
      const ri = i * band + D - i;
      const from = Math.max(0, i - D);
      for (let j = from; j <= i; j++) {
        const rj = j * band + D - j;
        let s = A[ri + j];
        for (let k = Math.max(from, j - D); k < j; k++) s -= A[ri + k] * A[rj + k];
        if (j < i) A[ri + j] = s / A[rj + j];
        else if (s <= 0) return false;
        else A[ri + i] = Math.sqrt(s);
      }
      let y = d[i];
      for (let k = from; k < i; k++) y -= A[ri + k] * d[k];
      d[i] = y / A[ri + i];
    }
    for (let i = n - 1; i >= 0; i--) {
      const ri = i * band + D - i;
      d[i] /= A[ri + i];
      for (let k = Math.max(0, i - D); k < i; k++) d[k] -= A[ri + k] * d[i];
    }
    return true;
  }

  solve(tolerance = 1e-8, maxIterations = 30): SolveReport {
    for (let it = 0; it < maxIterations; it++) {
      this.assemble(true);
      const residual = this.freeResidual();
      if (residual < tolerance) return { iterations: it, residual, converged: true };
      let shift = 0;
      while (!this.newtonStep(shift)) {
        shift = shift === 0 ? 0.1 : shift * 4;
        if (shift > 1e3) return { iterations: it, residual, converged: false };
        this.assemble(true);
      }
      const E0 = this.totalEnergy();
      let a = 1;
      for (; a > 1e-6; a /= 2) {
        for (let i = 0; i < this.x.length; i++) this.trial[i] = this.x[i] + a * this.step[i];
        if (this.totalEnergy(this.trial) <= E0 + 1e-12 * Math.abs(E0) + 1e-14) break;
      }
      this.x.set(this.trial);
    }
    this.assemble(false);
    const residual = this.freeResidual();
    return { iterations: maxIterations, residual, converged: residual < tolerance };
  }

  recentre(): void {
    const { x, rest, nodes } = this;
    const middle = this.size / 2;
    let cx = 0, cy = 0;
    for (let q = 0; q < nodes; q++) { cx += x[2 * q]; cy += x[2 * q + 1]; }
    cx /= nodes; cy /= nodes;
    let along = 0, across = 0;
    for (let q = 0; q < nodes; q++) {
      const X = rest[2 * q] - middle, Y = rest[2 * q + 1] - middle, a = x[2 * q] - cx, b = x[2 * q + 1] - cy;
      along += a * X + b * Y;
      across += a * Y - b * X;
    }
    const norm = Math.hypot(along, across), c = along / norm, s = across / norm;
    for (let q = 0; q < nodes; q++) {
      const a = x[2 * q] - cx, b = x[2 * q + 1] - cy;
      x[2 * q] = middle + c * a - s * b;
      x[2 * q + 1] = middle + s * a + c * b;
    }
  }

  area(): number {
    const { n, x } = this;
    let s = 0;
    for (let e = 0; e < n * n; e++) {
      const [a, b, c, d] = this.corners(e);
      s += (x[2 * c] - x[2 * a]) * (x[2 * d + 1] - x[2 * b + 1]) - (x[2 * d] - x[2 * b]) * (x[2 * c + 1] - x[2 * a + 1]);
    }
    return s / 2;
  }

  fibreStretch(out: Float64Array<ArrayBuffer> = new Float64Array(this.tension.length)): Float64Array<ArrayBuffer> {
    const F: Mat2 = [0, 0, 0, 0];
    const B = Float64Array.from([-1, -1, 1, -1, 1, 1, -1, 1], (d) => d / (2 * this.h));
    for (let e = 0; e < out.length; e++) {
      this.deformation(this.x, this.corners(e), B, F);
      out[e] = Math.hypot(F[0] * this.fx + F[1] * this.fy, F[2] * this.fx + F[3] * this.fy);
    }
    return out;
  }

  pullOnLeftEdge(): number {
    this.assemble(false);
    let s = 0;
    for (let j = 0; j <= this.n; j++) s -= this.gradient[2 * this.node(0, j)];
    return s / this.size;
  }
}
