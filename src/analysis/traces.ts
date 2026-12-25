/** Fixed-cadence time series with bounded memory. NaN marks "not recorded". */
export class TraceBuffer {
  readonly columns: number;
  readonly capacity: number;
  private data: Float64Array;
  private head = 0;
  length = 0;
  /** Samples discarded because the capacity was reached. */
  dropped = 0;

  constructor(columns: number, capacity: number) {
    this.columns = columns;
    this.capacity = capacity;
    this.data = new Float64Array(columns * capacity);
  }

  push(row: ArrayLike<number>): void {
    const slot = (this.head + this.length) % this.capacity;
    for (let k = 0; k < this.columns; k++) this.data[slot * this.columns + k] = row[k];
    if (this.length < this.capacity) this.length++;
    else {
      this.head = (this.head + 1) % this.capacity;
      this.dropped++;
    }
  }

  /** Total number of rows ever pushed. */
  get total(): number { return this.length + this.dropped; }

  column(k: number): Float64Array {
    const out = new Float64Array(this.length);
    for (let r = 0; r < this.length; r++)
      out[r] = this.data[((this.head + r) % this.capacity) * this.columns + k];
    return out;
  }

  /** Forget one column's history, e.g. after its probe was moved. */
  blankColumn(k: number): void {
    for (let r = 0; r < this.capacity; r++) this.data[r * this.columns + k] = NaN;
  }

  /** Rows from absolute row number `from` onwards, row-major. */
  rowsSince(from: number): Float64Array {
    const start = Math.max(from - this.dropped, 0);
    const n = Math.max(0, this.length - start);
    const out = new Float64Array(n * this.columns);
    for (let r = 0; r < n; r++) {
      const s = ((this.head + start + r) % this.capacity) * this.columns;
      out.set(this.data.subarray(s, s + this.columns), r * this.columns);
    }
    return out;
  }
}
