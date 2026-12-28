import { describe, expect, it } from 'vitest';
import { nullclineU, nullclineV, reactionU, reactionV } from '../../src/electricity/model/reaction.ts';
import { BASELINE_PARAMS as P } from '../../src/electricity/model/types.ts';

const F = (u: number, v: number) => reactionU(u, v, P.k, P.a);
const G = (u: number, v: number) => reactionV(u, v, P.k, P.a, P.epsilon0, P.mu1, P.mu2);

describe('Aliev-Panfilov reaction', () => {
  it('has the resting state as an equilibrium', () => {
    expect(F(0, 0)).toBeCloseTo(0, 15);
    expect(G(0, 0)).toBeCloseTo(0, 15);
  });
  it('matches hand-evaluated values', () => {
    expect(F(0.5, 0)).toBeCloseTo(0.8, 12);
    expect(G(0.5, 0)).toBeCloseTo(0.024, 12);
    expect(F(1, 1)).toBeCloseTo(-1, 12);
    expect(G(1, 1)).toBeCloseTo(-0.0327692307692, 12);
    expect(F(0.05, 0)).toBeCloseTo(-0.019, 12);
    expect(G(0, 2)).toBeCloseTo(-2.6866666666667, 10);
  });
  it('vanishes on the nullclines drawn in the Cell Lab', () => {
    for (const u of [0.2, 0.5, 0.9]) {
      expect(F(u, nullclineU(u, P))).toBeCloseTo(0, 12);
      expect(G(u, nullclineV(u, P))).toBeCloseTo(0, 12);
    }
  });
});
