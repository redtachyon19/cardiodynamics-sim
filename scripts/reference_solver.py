#!/usr/bin/env python3
"""Independent reference solutions for the TypeScript solver.

Nothing here is shared with the application: the equations are re-typed, the
diffusion operator is assembled as a sparse matrix, and time integration is an
adaptive SciPy method with tight tolerances instead of forward Euler.

Writes tests/fixtures/cell_reference.json and tests/fixtures/tissue_reference.json.
"""
import json
from pathlib import Path

import numpy as np
from scipy.integrate import solve_ivp
from scipy.sparse import lil_matrix

ROOT = Path(__file__).resolve().parent.parent
P = dict(k=8.0, a=0.1, e0=0.01, m1=0.2, m2=0.3)
RTOL, ATOL = 1e-9, 1e-11


def reaction(u, v):
    cubic = P["k"] * u * (u - P["a"]) * (u - 1.0)
    eps = P["e0"] + P["m1"] * v / (u + P["m2"])
    return -cubic - u * v, -eps * (v + P["k"] * u * (u - P["a"] - 1.0))


def integrate(rhs, y0, breaks, t_eval, method):
    """Restart the integrator at every stimulus discontinuity."""
    out = np.empty((len(y0), len(t_eval)))
    y = np.asarray(y0, float)
    for lo, hi in zip(breaks[:-1], breaks[1:]):
        mid = 0.5 * (lo + hi)
        inside = (t_eval >= lo - 1e-12) & (t_eval <= hi + 1e-12)
        grid = np.unique(np.concatenate([np.clip(t_eval[inside], lo, hi), [hi]]))
        s = solve_ivp(lambda t, z: rhs(mid, z), (lo, hi), y, method=method,
                      t_eval=grid, rtol=RTOL, atol=ATOL)
        assert s.success, s.message
        for idx in np.where(inside)[0]:
            out[:, idx] = s.y[:, np.argmin(abs(grid - t_eval[idx]))]
        y = s.y[:, -1]
    return out


def cell():
    pulses = [(1.0, 1.0, 0.6), (45.0, 1.0, 0.6)]  # start, duration, amplitude
    t = np.round(np.arange(0, 120.01, 0.5), 10)

    def rhs(tm, y):
        du, dv = reaction(y[0], y[1])
        return [du + sum(A for s, d, A in pulses if s < tm < s + d), dv]

    y = integrate(rhs, [0.0, 0.0], [0, 1, 2, 45, 46, 120], t, "DOP853")
    return dict(params=P, rtol=RTOL, atol=ATOL, method="DOP853",
                pulses=[dict(start=s, duration=d, amplitude=A) for s, d, A in pulses],
                t=t.tolist(), u=y[0].tolist(), v=y[1].tolist())


def tissue():
    """32 x 24 cells, h = 0.4, slow block (D = 0.3) and an insulating disc."""
    nx, ny, h = 32, 24, 0.4
    X, Y = np.meshgrid((np.arange(nx) + 0.5) * h, (np.arange(ny) + 0.5) * h)
    D = np.ones((ny, nx))
    D[(X >= 5) & (X < 8) & (Y >= 0) & (Y < 4)] = 0.3
    D[((X - 7) ** 2 + (Y - 6.4) ** 2) <= 1.5**2] = 0.0
    tissue_cells = D.ravel() > 0
    n = nx * ny
    A = lil_matrix((n, n))
    for r in range(ny):
        for q in range(nx):
            for dr, dq in ((0, 1), (1, 0)):
                r2, q2 = r + dr, q + dq
                if r2 >= ny or q2 >= nx or D[r, q] == 0 or D[r2, q2] == 0:
                    continue
                g = 2.0 / (1.0 / D[r, q] + 1.0 / D[r2, q2]) / h**2
                i, j = r * nx + q, r2 * nx + q2
                A[i, j] += g; A[j, i] += g; A[i, i] -= g; A[j, j] -= g
    A = A.tocsr()
    stim = ((X < 1.2) & (Y < 6)).ravel() & tissue_cells

    def rhs(tm, y):
        u, v = y[:n], y[n:]
        du, dv = reaction(u, v)
        du = du + A @ u + (1.2 if tm < 1.0 else 0.0) * stim
        return np.concatenate([du, dv])

    t = np.array([2.0, 6.0, 12.0, 30.0])
    y = integrate(rhs, np.zeros(2 * n), [0, 1, 30], t, "RK45")
    return dict(nx=nx, ny=ny, h=h, method="RK45", rtol=RTOL, atol=ATOL, t=t.tolist(),
                u=np.round(y[:n].T, 10).tolist(), v=np.round(y[n:].T, 10).tolist())


if __name__ == "__main__":
    out = ROOT / "tests" / "fixtures"
    out.mkdir(parents=True, exist_ok=True)
    for name, f in (("cell", cell), ("tissue", tissue)):
        (out / f"{name}_reference.json").write_text(json.dumps(f()))
        print("wrote", name)
