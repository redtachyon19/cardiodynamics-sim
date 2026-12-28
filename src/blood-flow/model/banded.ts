export class BandedSolver {
  private readonly n: number;
  private readonly half: number;
  private readonly width: number;
  private readonly a: Float64Array;

  constructor(n: number, half: number) {
    this.n = n;
    this.half = half;
    this.width = 2 * half + 1;
    this.a = new Float64Array(n * this.width);
  }

  add(row: number, col: number, value: number): void {
    if (Math.abs(col - row) > this.half) throw new RangeError('Entry outside the band.');
    this.a[row * this.width + col - row + this.half] += value;
  }

  factor(): void {
    const { n, half, width, a } = this;
    for (let k = 0; k < n; k++) {
      const pivot = a[k * width + half];
      if (Math.abs(pivot) < 1e-14) throw new Error('The flow equations could not be factored.');
      for (let i = k + 1; i <= Math.min(n - 1, k + half); i++) {
        const ri = i * width + half - i, rk = k * width + half - k;
        const m = a[ri + k] / pivot;
        a[ri + k] = m;
        if (m !== 0) for (let j = k + 1; j <= Math.min(n - 1, k + half); j++) a[ri + j] -= m * a[rk + j];
      }
    }
  }

  solve(b: Float64Array): void {
    const { n, half, width, a } = this;
    for (let i = 0; i < n; i++) {
      const r = i * width + half - i;
      let s = b[i];
      for (let j = Math.max(0, i - half); j < i; j++) s -= a[r + j] * b[j];
      b[i] = s;
    }
    for (let i = n - 1; i >= 0; i--) {
      const r = i * width + half - i;
      let s = b[i];
      for (let j = Math.min(n - 1, i + half); j > i; j--) s -= a[r + j] * b[j];
      b[i] = s / a[r + i];
    }
  }
}
