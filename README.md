# Cardiodynamics Sim

Three simulations of how a heart works, running live in your browser.

A heartbeat is a chain. An electrical signal spreads through the heart muscle, the signal makes the muscle squeeze, and the squeeze pushes blood through the body. This project has one tab for each link:

| Tab | The question it answers | Physics | Status |
|---|---|---|---|
| **Electricity** | How does the signal spread, and how does it go wrong? | Reaction–diffusion | Built |
| **Contraction** | How does the signal make muscle shorten? | Nonlinear elasticity | Built |
| **Blood flow** | What happens to blood in a narrowed artery? | Navier–Stokes | Next |

![The home page](docs/images/home.png)

Nothing on screen is a recording. Every picture, curve and number comes from equations being solved while you watch.

> These are teaching models in simplified units. They are not medical tools, and the three tabs are separate models, not one connected heart.

## Contents

1. [Run it](#run-it)
2. [Electricity](#electricity)
3. [Contraction](#contraction)
4. [Can the results be trusted?](#can-the-results-be-trusted)
5. [How the code is organised](#how-the-code-is-organised)
6. [Commands](#commands)
7. [Deploy](#deploy)
8. [Further reading](#further-reading)

## Run it

You need [Node.js](https://nodejs.org) 22.18 or later.

```bash
npm ci
npm run dev
```

Open the address it prints. There is no account, server or database.

## Electricity

Heart muscle cells pass an electrical signal to their neighbours, a bit like a row of falling dominoes that stand themselves back up. While a cell is standing back up it cannot fall again. That short pause normally keeps the signal moving one way. When it fails, the signal can curl into a **spiral** that keeps re-exciting the tissue, the pattern behind some dangerous heart rhythms.

![A spiral wave in the Electricity tab](docs/electricity/images/tissue.png)

**What you can do**

- Pick one of eight experiments, from a single wave to a sustained spiral.
- Click the tissue to stimulate it, or draw an obstacle or a slow region.
- Read the signal at up to four probes, and replay any moment.
- Compare two runs side by side, or study one cell on its own.

**Try this first:** open Electricity, choose *Spiral reentry*, set the speed to *Max* and watch the second stimulus at time 47 break the wave.

Full explanation: [docs/electricity](docs/electricity/README.md)

## Contraction

When the signal arrives, muscle fibres pull. The sheet gets shorter along its fibres, wider across them, and thicker. To pump, muscle has to pull **together**, so timing matters as much as strength:

| Experiment | How far the sheet squeezes in one beat |
|---|---|
| Every spot excited at once | 16.5% |
| A wave crossing the sheet | 2.8% |
| A spiral | 0.9% |

![A spiral wave deforming the muscle sheet](docs/contraction/images/spiral.png)

**What you can do**

- Run the three experiments and compare the squeeze.
- Change the strength, delay and fibre direction while it runs.
- Hold the ends, so that the muscle pulls without shortening.

**Try this first:** open Contraction, run *All together*, then *Spiral*, and watch the shortening curve go flat.

Full explanation: [docs/contraction](docs/contraction/README.md)

## Can the results be trusted?

Each solver is compared with something it did not produce: an exact formula, or a second solver written separately in Python. The tests run on every push.

| Simulation | Check | Result |
|---|---|---|
| Electricity | Diffusion against the exact solution | Error falls 4× when the grid spacing is halved, as it should |
| Electricity | Tissue with an obstacle against a separate SciPy solver | Error halves when the timestep is halved, as it should |
| Electricity | Wave speed against a separate cable solver | 0.54% low at the default settings |
| Contraction | Even pull against the exact formula | Same to 12 digits |
| Contraction | Uneven pull against a separate finite element solver | Within 0.03% of the sheet's width |

This shows that the equations are solved correctly. It does not show that they describe a particular person's heart.

## How the code is organised

Each simulation has a folder with the same name in `src`, `tests`, `scripts`, `results` and `docs`. Inside `src`, `model/` always holds the equations and contains no browser code.

```text
src/
  app/               page header, home page, routing
  shared/            charts, controls, colours and styles used by every tab
  electricity/       model/ analysis/ workers/ rendering/ state/ components/ views/
  contraction/       model/ worker/ rendering/ views/
tests/
  electricity/  contraction/     checks of the solvers
  e2e/                           checks of the app in a real browser
scripts/             reference solutions, accuracy studies, images and reports
results/             the measured numbers behind the docs
examples/            experiment files you can open in the app
docs/                explanations
```

More detail: [docs/architecture.md](docs/architecture.md)

## Commands

| Command | What it does |
|---|---|
| `npm run dev` | Start the app for development |
| `npm run build` | Type-check and build the site into `dist/` |
| `npm run preview` | Serve the built site |
| `npm test` | Run the solver tests |
| `npm run test:e2e` | Run the browser tests (once first: `npx playwright install chromium`) |
| `npm run validate:electricity`<br>`npm run validate:contraction` | Repeat the accuracy studies, about a minute each |
| `npm run presets:electricity` | Run every electricity experiment in full and check its outcome |
| `npm run images:contraction` | Redraw the contraction pictures |
| `npm run benchmark` | Measure solver speed |
| `npm run report` | Rebuild the accuracy reports from the measured numbers |
| `npm run screenshots` | Retake the images in `docs/` (needs `npm run preview` running) |
| `npm run reference:electricity`<br>`npm run reference:contraction` | Recompute the Python references (first: `pip install -r scripts/requirements.txt`) |

## Deploy

The build is a folder of static files, so any static host works. `wrangler.jsonc` holds the settings for Cloudflare Workers:

| Setting | Value |
|---|---|
| Build command | `npm run build` |
| Deploy command | `npx wrangler deploy` |

## Further reading

- [Documentation index](docs/README.md)
- [Glossary](docs/glossary.md), for any word you do not know
