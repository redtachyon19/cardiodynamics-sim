# Cardiac Dynamics Lab

A browser laboratory for waves in excitable tissue. It solves the Aliev–Panfilov reaction–diffusion equations live, lets you change the tissue and the stimuli, and measures what happens.

![Spiral reentry developing in the lab](docs/images/demo.gif)

**The question:** how do local excitation, recovery and electrical coupling produce organized waves, conduction block and reentry? And how does that activity appear at a virtual recording lead?

Every field, trace and number on screen comes from the running solver. Nothing is prerecorded.

> Educational computational model. Not validated for clinical use. All quantities are in normalized model units.

## Run it

Needs Node 22.18 or later.

```bash
npm ci
npm run dev        # development server
npm run build      # static site in dist/
npm run preview    # serve the build
```

`dist/` works from any static host and any path. For GitHub Pages, set **Settings > Pages > Source** to "GitHub Actions" and start the **Deploy to GitHub Pages** workflow by hand. There is no live deployment yet.

## What you can do

| View | Contents |
|---|---|
| **Tissue** | Eight experiments. Excitation, recovery, activation time and coupling fields, plus a 3D surface of u. Add stimuli, obstacles and slow regions by pointing. Up to four movable probes, movable lead electrodes, replay of stored frames, export and import |
| **Single cell** | The same equations without coupling: two-pulse experiment, phase plane with nullclines, recovery scan |
| **Compare** | Two runs that differ in one property, advanced to the same model time |
| **Methods** | Equations, discretization, definitions, measured verification results, limitations |

![Wave passing an insulating obstacle](docs/images/lab-obstacle.png)

![Height surface of a spiral wave](docs/images/surface-spiral.png)

## Model and method

```text
du/dt = div(D grad u) - k u (u - a)(u - 1) - u v + I_stim
dv/dt = -(epsilon0 + mu1 v / (u + mu2)) (v + k u (u - a - 1))
```

Conservative finite-volume fluxes with no-flux edges and obstacles, forward Euler in double precision, automatic timestep limit. Details: [model](docs/MODEL.md), [numerical methods](docs/NUMERICAL_METHODS.md), [limitations](docs/LIMITATIONS.md), [design](docs/DESIGN.md).

## Verification

Measured results, in full in [docs/VALIDATION.md](docs/VALIDATION.md):

- Second-order convergence in space against the exact heat-equation solution (orders 2.04, 1.99, 2.00).
- First-order convergence in time against independent SciPy solutions, for a single cell and for tissue with an obstacle.
- Planar wave speed 1.58363 when extrapolated to dt = 0, against 1.58364 from an independent cable solver on the same spacing. At the default settings the speed is 0.54% below the fully converged value.
- All eight presets verified over their whole observation window. The spiral keeps rotating for 252 time units after the last stimulus, with a period that agrees within 0.4% across three grids.

This shows that the equations are solved correctly. It does not show that they describe a particular heart.

```bash
npm test                  # unit, numerical and integration tests
npm run test:e2e          # browser tests (once: npx playwright install chromium)
npm run validate          # refinement studies, about 1 minute on 4 cores
npm run presets:verify    # full preset runs and thumbnails, about 1 minute
npm run benchmark         # solver throughput
npm run report            # rebuild docs/VALIDATION.md from the results

pip install -r scripts/requirements.txt
npm run reference                      # independent SciPy references
python3 scripts/verify_convergence.py  # independent cable reference
```

## Structure

```text
src/simulation/      equations, grid, fluxes, time stepping, engine, workers, presets
src/analysis/        activation, action potentials, speed, lead, phase, export
src/visualization/   field, contour and surface rendering, colour maps
src/state/           worker client, traces, replay
src/views/, src/components/   interface
scripts/             Python references, validation, benchmark, report
tests/               unit, numerical, integration, e2e
examples/            extra recipes and measured results
```

`simulation/` and `analysis/` run headless in Node; the interface only displays their output.

## 90-second demo

1. Open the lab. The planar wave starts by itself; watch probes A and B fire in order.
2. Point at the field to read u and v. The lower chart is the virtual lead, computed from the same state.
3. Choose **Insulating obstacle**, then **Activation**, to see the wave bend around the disc.
4. Open **Compare** for the measured delay: probe B activates 1.88 time units later than in uniform tissue.
5. Choose **Spiral reentry** with speed **Max**, then switch to **3D**.
6. Open **Methods** and scroll to Verification.

## References

1. R. R. Aliev, A. V. Panfilov (1996). A simple two-variable model of cardiac excitation. *Chaos, Solitons & Fractals* 7(3), 293–301. [doi:10.1016/0960-0779(95)00089-5](https://doi.org/10.1016/0960-0779(95)00089-5)
2. Multiparametric analysis of geometric features of fibrotic textures leading to cardiac arrhythmias (2021). [PMC8548304](https://pmc.ncbi.nlm.nih.gov/articles/PMC8548304/)
3. openCARP, [Lead field ECG](https://opencarp.org/documentation/examples/02_ep_tissue/09_leadfield)
4. openCARP, [Getting started](https://opencarp.org/getting-started)
