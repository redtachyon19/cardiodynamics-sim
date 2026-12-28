# Electricity

[Documentation](../README.md) / Electricity

How an electrical signal spreads through a flat sheet of heart muscle.

![Spiral wave](images/tissue.png)

- [In plain words](#in-plain-words)
- [What each page shows](#what-each-page-shows)
- [The eight experiments](#the-eight-experiments)
- [The equations](#the-equations)
- [How they are solved](#how-they-are-solved)
- [How things are measured](#how-things-are-measured)
- [What the model leaves out](#what-the-model-leaves-out)
- [Sources](#sources)

## In plain words

Three things decide what happens at each spot:

1. **Excitation.** Push a cell past a threshold and it fires by itself.
2. **Recovery.** After firing it needs a rest before it can fire again.
3. **Coupling.** A firing cell pushes its neighbours.

Together these give waves. A wave cannot turn around, because the tissue behind it is still resting. But stimulate at the wrong moment and part of the new wave is blocked while the rest goes on. The broken end then curls up, and the result is a spiral that keeps going without any further stimulus.

## What each page shows

| Page | Contents |
|---|---|
| **Tissue** | The sheet itself, with probes, a virtual lead, editing tools, replay and export |
| **Single cell** | The same equations without neighbours. Send two pulses and see when the second one fails |
| **Compare** | Two runs that differ in one property, shown at the same model time |
| **Methods** | The equations and the measured accuracy, inside the app |

| | |
|---|---|
| ![Obstacle](images/obstacle.png) A wave bending around an obstacle | ![Surface](images/surface.png) The same data as a 3D surface |
| ![Single cell](images/single-cell.png) One cell given two pulses | ![Compare](images/compare.png) Two runs compared |

## The eight experiments

Each row shows the excitation at four moments. Every experiment was run in full and its outcome checked by `npm run presets:electricity`.

| Experiment | What happens | |
|---|---|---|
| Planar wave | One wave crosses the sheet | ![](images/planar-frames.png) |
| Paced tissue | Six pulses, six waves | ![](images/paced-frames.png) |
| Premature pulse | The second pulse comes too soon and is blocked | ![](images/premature-frames.png) |
| Insulating obstacle | The wave splits, goes round and rejoins | ![](images/obstacle-frames.png) |
| Low-coupling region | The wave is delayed locally | ![](images/slow-region-frames.png) |
| Spiral reentry | A broken wave curls into a lasting spiral | ![](images/spiral-frames.png) |
| Circulation around an obstacle | The rotation is anchored to a hole | ![](images/pinned-frames.png) |
| Seeded obstacle texture | A wave threads through scattered obstacles | ![](images/texture-frames.png) |

## The equations

The Aliev–Panfilov model has two quantities at every point: excitation `u` and recovery `v`.

```math
\frac{\partial u}{\partial t} = \nabla\cdot(D\,\nabla u) - k\,u\,(u-a)(u-1) - u\,v + I_{\text{stim}}
```

```math
\frac{\partial v}{\partial t} = -\left(\varepsilon_0 + \frac{\mu_1 v}{u+\mu_2}\right)\bigl(v + k\,u\,(u-a-1)\bigr)
```

The first term spreads the signal. The second makes a cell fire above the threshold `a`. The third shuts it down as `v` grows. No signal leaves through the edges of the sheet or enters an obstacle.

| Symbol | Default | Allowed | Meaning |
|---|---|---|---|
| `D` | 1 | 0 to 4 | Coupling between neighbours |
| `k` | 8 | 4 to 12 | Strength of the local reaction |
| `a` | 0.1 | 0.05 to 0.25 | Threshold |
| `ε₀` | 0.01 | 0.002 to 0.05 | Base recovery rate |
| `μ₁` | 0.2 | 0.05 to 0.4 | How recovery depends on `v` |
| `μ₂` | 0.3 | 0.1 to 1 | How recovery depends on `u` |

The allowed ranges are narrow on purpose. Outside them `v` can run off to infinity. A SciPy solver does the same, so this comes from the equations and not from the code.

## How they are solved

- **Space.** The sheet is a grid of square cells. What flows out of one cell flows into its neighbour, so nothing is lost.
- **Time.** Forward Euler: new value = old value + rate × timestep. The timestep is chosen to stay stable:

```math
\Delta t \le \min\left(\Delta t_{\text{requested}},\; 0.8\,\frac{h^2}{4D},\; 0.02\right)
```

- **Stimuli** deliver exactly the chosen amount whatever the timestep.
- **Safety.** Values are never forced back into range. If they leave it, the run stops and reports where.

The equations are in [`reaction.ts`](../../src/electricity/model/reaction.ts), the spreading in [`diffusion.ts`](../../src/electricity/model/diffusion.ts) and the stepping in [`integrator.ts`](../../src/electricity/model/integrator.ts).

How accurate this is: [accuracy report](validation.md).

## How things are measured

| Measurement | Definition |
|---|---|
| Activation time | First moment `u` rises through 0.5 |
| Speed A→B | Distance between two probes divided by the delay. Left blank if the tissue between them is not uniform |
| APD90 | Time from firing until 90% of the way back to rest |
| Virtual lead | `S = ∫ (1/r_B − 1/r_A) ∇·(D∇u) dA`, for two electrodes above the sheet |
| Phase singularity | A point around which the fire-and-recover cycle winds exactly once |

## What the model leaves out

- Real cells have dozens of ion channels. Two variables replace them all.
- The sheet is flat and conducts equally in every direction. Real muscle is thick and conducts faster along its fibres.
- The virtual lead is not an ECG. There are no atria, ventricles or body around the sheet.
- The outcomes hold for these shapes and settings. They say nothing about a patient's risk.
- Curved obstacles are built from whole squares, so their edges are stepped.
- Tested in Chromium only.

## Sources

1. R. R. Aliev, A. V. Panfilov (1996). A simple two-variable model of cardiac excitation. *Chaos, Solitons & Fractals* 7(3), 293–301. [doi:10.1016/0960-0779(95)00089-5](https://doi.org/10.1016/0960-0779(95)00089-5)
2. Multiparametric analysis of geometric features of fibrotic textures leading to cardiac arrhythmias (2021). [PMC8548304](https://pmc.ncbi.nlm.nih.gov/articles/PMC8548304/). The constants are meant to follow this paper but have not yet been checked against it.
3. openCARP, [Lead field ECG](https://opencarp.org/documentation/examples/02_ep_tissue/09_leadfield)

## Your own experiments

**Export > Experiment recipe** saves a run as a small file, and **Export > Open a recipe…** loads one. Two examples are in [`examples/electricity`](../../examples/electricity):

- `premature-32.json`: the second pulse comes a little later and gets through.
- `spiral-late-s2.json`: the second stimulus comes too late, so no spiral forms.
