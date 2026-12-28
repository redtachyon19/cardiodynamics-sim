export type Mat2 = [number, number, number, number];

export function determinant(F: Mat2): number {
  return F[0] * F[3] - F[1] * F[2];
}

export function energy(F: Mat2, tension: number, fx: number, fy: number): number {
  const J = determinant(F);
  const px = F[0] * fx + F[1] * fy, py = F[2] * fx + F[3] * fy;
  return 0.5 * (F[0] ** 2 + F[1] ** 2 + F[2] ** 2 + F[3] ** 2 + 1 / (J * J) - 3) + 0.5 * tension * (px * px + py * py);
}

export function stress(F: Mat2, tension: number, fx: number, fy: number, out: Mat2): void {
  const j3 = determinant(F) ** -3;
  const px = tension * (F[0] * fx + F[1] * fy), py = tension * (F[2] * fx + F[3] * fy);
  out[0] = F[0] - j3 * F[3] + px * fx;
  out[1] = F[1] + j3 * F[2] + px * fy;
  out[2] = F[2] + j3 * F[1] + py * fx;
  out[3] = F[3] - j3 * F[0] + py * fy;
}

export function tangent(F: Mat2, tension: number, fx: number, fy: number, out: Float64Array): void {
  const J = determinant(F);
  const j3 = J ** -3, k = 3 * J ** -4;
  const cof = [F[3], -F[2], -F[1], F[0]];
  for (let p = 0; p < 4; p++) for (let q = 0; q < 4; q++) out[4 * p + q] = k * cof[p] * cof[q] + (p === q ? 1 : 0);
  out[3] -= j3; out[12] -= j3;
  out[6] += j3; out[9] += j3;
  for (const r of [0, 2]) {
    out[4 * r + r] += tension * fx * fx;
    out[4 * r + r + 1] += tension * fx * fy;
    out[4 * (r + 1) + r] += tension * fx * fy;
    out[4 * (r + 1) + r + 1] += tension * fy * fy;
  }
}
