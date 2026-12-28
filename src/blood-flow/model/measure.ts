import type { FlowSolver } from './solver.ts';

export function axisPressure(s: FlowSolver, acceleration: (i: number) => number = () => 0): Float64Array {
  const p = new Float64Array(s.nx + 1);
  const pull = (i: number) => acceleration(i) + 2 * s.nu * s.omega[s.at(i, 0)];
  for (let i = 1; i <= s.nx; i++)
    p[i] = p[i - 1] - 0.5 * s.dx * (pull(i) + pull(i - 1)) - 0.5 * (s.axialSpeed(i, 0) ** 2 - s.axialSpeed(i - 1, 0) ** 2);
  return p;
}

export function reversedLength(s: FlowSolver): number {
  let length = 0;
  for (let i = 1; i < s.nx; i++) if (s.wallShear(i) < 0) length += s.dx;
  return length;
}
