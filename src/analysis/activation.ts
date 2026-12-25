/** Threshold-crossing event detection on a sampled trace. */

export interface ActionPotential {
  /** Interpolated upward crossing of the activation threshold. */
  tActivation: number;
  uRest: number;
  uPeak: number;
  tPeak: number;
  /** Interpolated crossings of u90 = uRest + 0.1 (uPeak - uRest). */
  tUp90: number | null;
  tDown90: number | null;
  /** tDown90 - tUp90, or null while pending / if the event is not separable. */
  apd90: number | null;
  status: 'complete' | 'pending' | 'interrupted';
}

/** Interpolated time at which the segment (t0,u0)-(t1,u1) reaches `level`; null if not bracketed. */
export function crossing(t0: number, u0: number, t1: number, u1: number, level: number): number | null {
  const up = u0 < level && u1 >= level;
  const down = u0 > level && u1 <= level;
  if (!up && !down) return null;
  return t0 + ((t1 - t0) * (level - u0)) / (u1 - u0);
}

/** Baseline is the minimum of u in this window before activation (model time). */
export const REST_WINDOW = 5;
/** Smaller events are ignored: an activation must rise at least this far above its baseline. */
export const MIN_AMPLITUDE = 0.3;

/**
 * Segment a trace into action potentials.
 *
 * An event starts at each upward crossing of `threshold` and extends to the next
 * one (or the end of the trace). The model APD90 runs from the last upward
 * crossing of u90 before the peak to the first downward crossing after it.
 * If the next event begins before u90 is reached the event is 'interrupted' and
 * has no APD; if the trace ends first it is 'pending'.
 */
export function detectActionPotentials(
  t: ArrayLike<number>, u: ArrayLike<number>, threshold: number,
): ActionPotential[] {
  const n = t.length;
  const ups: number[] = [];
  for (let i = 1; i < n; i++) if (u[i - 1] < threshold && u[i] >= threshold) ups.push(i);
  const out: ActionPotential[] = [];
  ups.forEach((iUp, e) => {
    const end = e + 1 < ups.length ? ups[e + 1] - 1 : n - 1;
    const lower = e > 0 ? ups[e - 1] : 0;
    let iRest = iUp - 1;
    for (let i = iUp - 1; i >= lower && t[i] >= t[iUp] - REST_WINDOW; i--) if (u[i] < u[iRest]) iRest = i;
    let iPeak = iUp;
    for (let i = iUp; i <= end; i++) if (u[i] > u[iPeak]) iPeak = i;
    const uRest = u[iRest];
    const uPeak = u[iPeak];
    if (!(uPeak - uRest >= MIN_AMPLITUDE)) return;
    const u90 = uRest + 0.1 * (uPeak - uRest);
    let tUp90: number | null = null;
    for (let i = iUp; i > iRest && tUp90 === null; i--)
      if (u[i - 1] < u90 && u[i] >= u90) tUp90 = crossing(t[i - 1], u[i - 1], t[i], u[i], u90);
    let tDown90: number | null = null;
    for (let i = iPeak + 1; i <= end && tDown90 === null; i++)
      if (u[i - 1] > u90 && u[i] <= u90) tDown90 = crossing(t[i - 1], u[i - 1], t[i], u[i], u90);
    const complete = tUp90 !== null && tDown90 !== null;
    out.push({
      tActivation: crossing(t[iUp - 1], u[iUp - 1], t[iUp], u[iUp], threshold)!,
      uRest, uPeak, tPeak: t[iPeak], tUp90, tDown90,
      apd90: complete ? tDown90! - tUp90! : null,
      status: complete ? 'complete' : e + 1 < ups.length ? 'interrupted' : 'pending',
    });
  });
  return out;
}
