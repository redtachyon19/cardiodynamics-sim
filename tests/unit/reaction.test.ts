import { describe, expect, it } from 'vitest';
import { nullclineU, nullclineV, reactionU, reactionV } from '../../src/simulation/reaction.ts';
import { BASELINE_PARAMS as P } from '../../src/simulation/types.ts';

const F = (u: number, v: number) => reactionU(u, v, P.k, P.a);
const G = (u: number, v: number) => reactionV(u, v, P.k, P.a, P.epsilon0, P.mu1, P.mu2);

describe('Aliev-Panfilov reaction', () => {
  it('has the resting state as an equilibrium', () => {
    expect(F(0, 0)).toBeCloseTo(0, 15);
    expect(G(0, 0)).toBeCloseTo(0, 15);
  });
  it('matches hand-evaluated values', () => {
    // u=.5, v=0: F = -8*.5*.4*(-.5) = .8;  G = -.01*(8*.5*(-.6)) = .024
    expect(F(0.5, 0)).toBeCloseTo(0.8, 12);
    expect(G(0.5, 0)).toBeCloseTo(0.024, 12);
    // u=1, v=1: F = -1;  G = -(.01 + .2/1.3)*(1 + 8*(-.1)) = -(.01+.153846)*.2
    expect(F(1, 1)).toBeCloseTo(-1, 12);
    expect(G(1, 1)).toBeCloseTo(-0.0327692307692, 12);
    // u=.05 is below a: decays. F = -8*.05*(-.05)*(-.95) = -.019
    expect(F(0.05, 0)).toBeCloseTo(-0.019, 12);
    // u=0, v=2: F = 0;  G = -(.01 + .4/.3)*2
    expect(G(0, 2)).toBeCloseTo(-2.6866666666667, 10);
  });
  it('vanishes on the nullclines drawn in the Cell Lab', () => {
    for (const u of [0.2, 0.5, 0.9]) {
      expect(F(u, nullclineU(u, P))).toBeCloseTo(0, 12);
      expect(G(u, nullclineV(u, P))).toBeCloseTo(0, 12);
    }
  });
});
