#!/usr/bin/env python3
import json
from pathlib import Path

import numpy as np
from scipy.sparse.linalg import spsolve
from skfem import Basis, BilinearForm, ElementQuad2, ElementVector, LinearForm, MeshQuad

ROOT = Path(__file__).resolve().parents[2]
ANGLE = np.deg2rad(30)
FIBRE = np.array([np.cos(ANGLE), np.sin(ANGLE)])


def tension(x):
    return 0.9 * np.exp(-((x[0] - 0.35) ** 2 + (x[1] - 0.6) ** 2) / 0.08)


def cofactor(F):
    return np.array([[F[1, 1], -F[1, 0]], [-F[0, 1], F[0, 0]]])


def solve(n, support):
    mesh = MeshQuad.init_tensor(np.linspace(0, 1, n + 1), np.linspace(0, 1, n + 1))
    basis = Basis(mesh, ElementVector(ElementQuad2()), intorder=6)

    def kinematics(w):
        F = w["u"].grad.copy()
        F[0, 0] += 1
        F[1, 1] += 1
        return F, F[0, 0] * F[1, 1] - F[0, 1] * F[1, 0], tension(w.x)

    @LinearForm
    def residual(v, w):
        F, J, T = kinematics(w)
        pull = np.einsum("ij...,j->i...", F, FIBRE)
        P = F - cofactor(F) / J**3 + T * np.einsum("i...,j->ij...", pull, FIBRE)
        return np.einsum("ij...,ij...->...", P, v.grad)

    @BilinearForm
    def jacobian(du, v, w):
        F, J, T = kinematics(w)
        dF = du.grad
        C = cofactor(F)
        dJ = np.einsum("ij...,ij...->...", C, dF)
        pull = np.einsum("ij...,j->i...", dF, FIBRE)
        dP = dF + 3 * dJ * C / J**4 - cofactor(dF) / J**3 + T * np.einsum("i...,j->ij...", pull, FIBRE)
        return np.einsum("ij...,ij...->...", dP, v.grad)

    loc = basis.doflocs

    def find(px, py, component):
        near = np.flatnonzero(np.hypot(loc[0] - px, loc[1] - py) < 1e-9)
        return sorted(near)[component]

    if support == "left":
        fixed = np.flatnonzero(np.abs(loc[0]) < 1e-9)
    else:
        fixed = np.array([find(0.5, 0.5, 0), find(0.5, 0.5, 1), find(1.0, 0.5, 1)])
    free = np.setdiff1d(np.arange(basis.N), fixed)
    u = np.zeros(basis.N)
    for _ in range(30):
        field = basis.interpolate(u)
        r = residual.assemble(basis, u=field)
        if np.abs(r[free]).max() < 1e-13:
            break
        K = jacobian.assemble(basis, u=field)
        u[free] -= spsolve(K[free][:, free].tocsc(), r[free])
    else:
        raise RuntimeError("no convergence")
    points = [(0, 0), (1, 0), (1, 1), (0, 1), (0.5, 1), (0, 0.5), (0.25, 0.75), (0.75, 0.25)]
    return [[p[0], p[1], u[find(*p, 0)], u[find(*p, 1)]] for p in points]


if __name__ == "__main__":
    out = {}
    for support in ("free", "left"):
        coarse, fine = solve(24, support), solve(48, support)
        change = np.abs(np.array(coarse) - np.array(fine)).max()
        print(support, "largest change between meshes:", change)
        out[support] = {"points": fine, "meshChange": change}
    path = ROOT / "tests" / "contraction" / "fixtures" / "sheet_reference.json"
    path.write_text(json.dumps(out, indent=1) + "\n")
