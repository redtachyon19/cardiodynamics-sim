import type { FlowEngine } from '../model/engine.ts';
import type { FlowFrame } from './protocol.ts';

export function takeFrame(e: FlowEngine): FlowFrame {
  const s = e.solver;
  const n = (s.nx + 1) * (s.nr + 1);
  const axial = new Float32Array(n), radial = new Float32Array(n);
  for (let i = 0; i <= s.nx; i++) for (let j = 0; j <= s.nr; j++) {
    axial[s.at(i, j)] = s.axialSpeed(i, j);
    radial[s.at(i, j)] = s.radialSpeed(i, j);
  }
  return { time: e.time, axial, radial, stream: Float32Array.from(s.psi), force: Float32Array.from(e.force), pressure: Float32Array.from(e.pressure) };
}
