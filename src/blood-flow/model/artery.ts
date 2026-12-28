export interface ArteryShape { narrowing: number; length: number }

export const THROAT = 6;
export const TOTAL = 26;

export function wall(shape: ArteryShape, x: number): { r: number; slope: number; curve: number } {
  const half = shape.length / 2, s = x - THROAT;
  if (Math.abs(s) >= half || shape.narrowing === 0) return { r: 1, slope: 0, curve: 0 };
  const k = Math.PI / half, a = shape.narrowing / 2;
  return { r: 1 - a * (1 + Math.cos(k * s)), slope: a * k * Math.sin(k * s), curve: a * k * k * Math.cos(k * s) };
}
