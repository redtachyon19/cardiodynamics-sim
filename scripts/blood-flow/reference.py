#!/usr/bin/env python3
import json
from pathlib import Path

import numpy as np
from scipy.sparse import bmat
from scipy.sparse.linalg import spsolve
from scipy.special import jv
from skfem import Basis, BilinearForm, ElementQuad1, ElementQuad2, ElementVector, LinearForm, MeshQuad

ROOT = Path(__file__).resolve().parents[2]
LENGTH, THROAT = 26.0, 6.0
STATIONS = [3.0, 5.0, 5.5, 6.0, 6.5, 7.0, 8.0, 10.0, 14.0]


def radius(x, narrowing, length):
    s = x - THROAT
    return np.where(np.abs(s) < length / 2, 1 - narrowing / 2 * (1 + np.cos(2 * np.pi * s / length)), 1.0)


def steady(reynolds, narrowing, length, nx, nr):
    nu = 2 / reynolds
    dense = np.linspace(THROAT - 3, THROAT + 5, nx * 2 // 3 + 1)
    xs = np.concatenate([np.linspace(0, dense[0], nx // 9 + 1)[:-1], dense, np.linspace(dense[-1], LENGTH, nx * 2 // 9 + 1)[1:]])
    xs = np.unique(np.concatenate([xs, STATIONS, [2.0, 16.0]]).round(10))
    etas = np.sin(np.linspace(0, np.pi / 2, nr + 1))
    mesh = MeshQuad.init_tensor(xs, etas)
    top = mesh.facets_satisfying(lambda x: np.abs(x[1] - 1) < 1e-9)
    p = mesh.p.copy()
    p[1] *= radius(p[0], narrowing, length)
    mesh = MeshQuad(p, mesh.t)
    V = Basis(mesh, ElementVector(ElementQuad2()), intorder=6)
    Q = Basis(mesh, ElementQuad1(), intorder=6)

    @BilinearForm
    def viscous(u, v, w):
        r = w.x[1]
        return nu * (r * np.einsum("ij...,ij...->...", u.grad, v.grad) + u[1] * v[1] / r)

    @BilinearForm
    def divergence(u, q, w):
        r = w.x[1]
        return -q * (r * (u.grad[0, 0] + u.grad[1, 1]) + u[1])

    @BilinearForm
    def convection(u, v, w):
        g = w["u"].grad
        r = w.x[1]
        a = np.einsum("j...,ij...->i...", w["u"], u.grad) + np.einsum("j...,ij...->i...", u, g)
        return r * np.einsum("i...,i...->...", a, v)

    @LinearForm
    def convection_rhs(v, w):
        a = np.einsum("j...,ij...->i...", w["u"], w["u"].grad)
        return w.x[1] * np.einsum("i...,i...->...", a, v)

    A = viscous.assemble(V)
    B = divergence.assemble(V, Q)
    loc = V.doflocs
    nodal = np.zeros(V.N, dtype=int)
    for table in (V.nodal_dofs, V.facet_dofs, V.interior_dofs):
        for component in range(table.shape[0]):
            nodal[table[component]] = component
    walls = V.get_dofs(top).all()
    inlet = np.flatnonzero(np.abs(loc[0]) < 1e-9)
    axis = np.flatnonzero((np.abs(loc[1]) < 1e-9) & (nodal == 1))
    fixed = np.unique(np.concatenate([walls, inlet, axis]))
    u = np.zeros(V.N)
    along = inlet[nodal[inlet] == 0]
    u[along] = 2 * (1 - loc[1, along] ** 2)
    u[walls] = 0
    pressure = np.zeros(Q.N)
    free = np.setdiff1d(np.arange(V.N), fixed)
    keep = np.concatenate([free, V.N + np.arange(Q.N)])
    for _ in range(40):
        field = V.interpolate(u)
        J = bmat([[A + convection.assemble(V, u=field), B.T], [B, None]]).tocsr()
        residual = np.concatenate([A @ u + convection_rhs.assemble(V, u=field) + B.T @ pressure, B @ u])
        change = spsolve(J[keep][:, keep].tocsc(), residual[keep])
        u[free] -= change[: len(free)]
        pressure -= change[len(free):]
        if np.abs(change).max() < 1e-10:
            break
    else:
        raise RuntimeError("no convergence")

    @LinearForm
    def vorticity(q, w):
        g = w["u"].grad
        return (g[1, 0] - g[0, 1]) * q

    @BilinearForm
    def mass(a, b, w):
        return a * b

    P = Basis(mesh, ElementQuad2(), intorder=6)
    omega = spsolve(mass.assemble(P).tocsc(), vorticity.assemble(P, u=V.interpolate(u)))
    speed = {round(x, 6): v for x, v in zip(loc[0, (loc[1] == 0) & (nodal == 0)], u[(loc[1] == 0) & (nodal == 0)])}
    on_wall = P.get_dofs(top).all()
    shear = {round(x, 6): nu * v for x, v in zip(P.doflocs[0, on_wall], omega[on_wall])}
    p_axis = {round(x, 6): v for x, v in zip(Q.doflocs[0, Q.doflocs[1] == 0], pressure[Q.doflocs[1] == 0])}
    return {
        "speed": [speed[x] for x in STATIONS], "shear": [shear[x] for x in STATIONS],
        "pressureDrop": p_axis[2.0] - p_axis[16.0],
    }


def womersley(alpha, amplitude, phases, radii):
    beta = 1j ** 1.5 * alpha
    shape = (1 - jv(0, beta * radii) / jv(0, beta)) / (1 - 2 * jv(1, beta) / (beta * jv(0, beta)))
    return [(2 * (1 - radii**2) + np.imag(amplitude * shape * np.exp(1j * phase))).tolist() for phase in phases]


if __name__ == "__main__":
    folder = ROOT / "tests" / "blood-flow" / "fixtures"
    cases = []
    for reynolds, narrowing, length in [(100, 0.3, 4.0), (200, 0.5, 4.0)]:
        coarse = steady(reynolds, narrowing, length, 135, 16)
        fine = steady(reynolds, narrowing, length, 270, 32)
        change = {k: float(np.abs(np.array(coarse[k]) - np.array(fine[k])).max()) for k in fine}
        print(reynolds, narrowing, "change between meshes", change)
        cases.append({"reynolds": reynolds, "narrowing": narrowing, "length": length, "stations": STATIONS, **fine, "meshChange": change})
    (folder / "narrowed_artery.json").write_text(json.dumps(cases, indent=1) + "\n")
    radii = np.linspace(0, 1, 9)
    phases = [0.0, np.pi / 2, np.pi, 3 * np.pi / 2]
    out = {"amplitude": 0.6, "radii": radii.tolist(), "phases": phases,
           "cases": [{"womersley": a, "speed": womersley(a, 0.6, phases, radii)} for a in (2.0, 6.0)]}
    (folder / "pulsing_pipe.json").write_text(json.dumps(out, indent=1) + "\n")
