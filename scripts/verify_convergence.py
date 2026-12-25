#!/usr/bin/env python3
"""Independent high-resolution reference for planar conduction velocity and APD90.

A planar wave in a uniform sheet is one-dimensional, so the reference solves the
1D cable (cell-centred, no-flux ends) with an adaptive implicit method (LSODA,
banded Jacobian) at h = 0.2, 0.1 and 0.05, then Richardson-extrapolates h -> 0.
Writes examples/results/cable_reference.json.
"""
import json
from pathlib import Path

import numpy as np
from scipy.integrate import solve_ivp

from reference_solver import reaction

L, XA, XB, TH = 51.2, 12.8, 38.4, 0.5


def run(h):
    n = round(L / h)
    x = (np.arange(n) + 0.5) * h
    stim = x < 2.0

    def rhs_factory(on):
        def rhs(_t, y):
            u, v = y[0::2], y[1::2]  # interleaved: bandwidth 2
            du, dv = reaction(u, v)
            f = np.diff(u) / h**2
            du[:-1] += f
            du[1:] -= f
            if on:
                du = du + 1.2 * stim
            out = np.empty_like(y)
            out[0::2], out[1::2] = du, dv
            return out
        return rhs

    # Probe positions are cell faces for these grids: average the two neighbours.
    probe = lambda y, xp: 0.5 * (y[2 * (round(xp / h) - 1)] + y[2 * round(xp / h)])
    t = np.arange(0, 60.0001, 0.02)
    y0, us = np.zeros(2 * n), []
    for lo, hi, on in ((0, 1, True), (1, 60, False)):
        te = t[(t >= lo) & (t < hi if on else t <= hi)]
        s = solve_ivp(rhs_factory(on), (lo, hi), y0, method="LSODA", lband=2, uband=2,
                      t_eval=np.append(te, hi) if te[-1] < hi - 1e-9 else te, rtol=1e-8, atol=1e-10)
        assert s.success
        us.append(np.array([[probe(s.y[:, q], XA), probe(s.y[:, q], XB)] for q in range(len(te))]))
        y0 = s.y[:, -1]
    u = np.vstack(us)
    cross = lambda w, lev, up: next(
        t[i - 1] + (t[i] - t[i - 1]) * (lev - w[i - 1]) / (w[i] - w[i - 1])
        for i in range(1, len(w)) if ((w[i - 1] < lev <= w[i]) if up else (w[i - 1] > lev >= w[i])))
    ta, tb = cross(u[:, 0], TH, True), cross(u[:, 1], TH, True)
    lev = 0.1 * u[:, 0].max()
    return dict(h=h, cv=(XB - XA) / (tb - ta), tA=ta, tB=tb,
                apd90=cross(u[:, 0], lev, False) - cross(u[:, 0], lev, True))


if __name__ == "__main__":
    rows = [run(h) for h in (0.2, 0.1, 0.05)]
    ext = {q: rows[2][q] + (rows[2][q] - rows[1][q]) / 3 for q in ("cv", "apd90")}
    order = float(np.log2(abs((rows[0]["cv"] - rows[1]["cv"]) / (rows[1]["cv"] - rows[2]["cv"]))))
    res = dict(method="1D cable, LSODA, rtol 1e-8, atol 1e-10", rows=rows, extrapolated=ext, cvOrder=order)
    out = Path(__file__).resolve().parent.parent / "examples" / "results" / "cable_reference.json"
    out.write_text(json.dumps(res, indent=2))
    print(json.dumps(res, indent=2))
