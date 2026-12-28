# Cardiodynamics Sim

Three simulations of how a heart works, running live in your browser.

**[Open the live site](https://cardiodynamics-sim.ishanvemireddy.com/)**

A heartbeat is a chain. An electrical signal spreads through the heart muscle, the signal makes the muscle squeeze, and the squeeze pushes blood through the body. This project has one tab for each link:

| Tab | The question it answers | Physics |
|---|---|---|
| **Electricity** | How does the signal spread, and how does it go wrong? | Reaction–diffusion |
| **Contraction** | How does the signal make muscle shorten? | Nonlinear elasticity |
| **Blood flow** | What happens to blood in a narrowed artery? | Navier–Stokes |

![The three simulations running: a spiral wave, a muscle sheet contracting, and blood pulsing through a narrowed artery](docs/images/demo.gif)

Nothing on screen is a recording. Every picture, curve and number comes from equations being solved while you watch.

> These are teaching models in simplified units. They are not medical tools, and the three tabs are separate models, not one connected heart.

## Contents

1. [Run it](#run-it)
2. [Electricity](#electricity)
3. [Contraction](#contraction)
4. [Blood flow](#blood-flow)
5. [Can the results be trusted?](#can-the-results-be-trusted)
6. [How the code is organised](#how-the-code-is-organised)
7. [Commands](#commands)
8. [Deploy](#deploy)
9. [Further reading](#further-reading)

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

## Blood flow

Blood flows through an artery that you can narrow. The same blood has to pass through a smaller gap, so it speeds up, costs more pressure to push, and rubs harder on the wall. Behind the gap, some of it runs backwards:

| Artery | Top speed | Pressure loss | Force on the wall |
|---|---|---|---|
| Healthy | 2.0 | 1.0 | 1.0 |
| 30% narrower | 2.9 | 1.8 | 6.6 |
| 50% narrower | 5.1 | 7.1 | 22.7 |

Pressure loss and force are compared with the healthy artery, speed with its average.

![Blood flowing through a narrowed artery](docs/blood-flow/images/severe.png)

**What you can do**

- Change how narrow the artery is, and how long the narrowing is.
- Make the flow steady, or let it pulse like a heartbeat.
- Follow particles or streamlines, with wall force and pressure drawn underneath.

**Try this first:** open Blood flow and move *Narrowing* from 0 to 50 percent. Blue marks blood running backwards.

Full explanation: [docs/blood-flow](docs/blood-flow/README.md)

## Can the results be trusted?

Each solver is compared with something it did not produce: an exact formula, or a second solver written separately in Python. The tests run on every push.

| Simulation | Check | Result |
|---|---|---|
| Electricity | Diffusion against the exact solution | Error falls 4× when the grid spacing is halved, as it should |
| Electricity | Tissue with an obstacle against a separate SciPy solver | Error halves when the timestep is halved, as it should |
| Electricity | Wave speed against a separate cable solver | 0.54% low at the default settings |
| Contraction | Even pull against the exact formula | Same to 12 digits |
| Contraction | Uneven pull against a separate finite element solver | Within 0.03% of the sheet's width |
| Blood flow | Steady and pulsing flow in a straight tube against exact solutions | Within 0.01, where the average speed is 1 |
| Blood flow | Narrowed artery against a separate finite element solver | Speed within 0.6%, pressure loss within 0.9%, wall force within 3.4% |

This shows that the equations are solved correctly. It does not show that they describe a particular person's heart.

## How the code is organised

Each simulation has a folder with the same name in `src`, `tests`, `scripts`, `results` and `docs`. Inside `src`, `model/` always holds the equations and contains no browser code.

```text
src/
  app/               page header, home page, routing
  shared/            charts, controls, colours and styles used by every tab
  electricity/       model/ analysis/ workers/ rendering/ state/ components/ views/
  contraction/       model/ worker/ rendering/ views/
  blood-flow/        model/ worker/ rendering/ views/
tests/
  electricity/  contraction/  blood-flow/     checks of the solvers
  e2e/                                        checks of the app in a real browser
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
| `npm run validate:electricity`<br>`npm run validate:contraction`<br>`npm run validate:blood-flow` | Repeat the accuracy studies, about a minute each |
| `npm run presets:electricity` | Run every electricity experiment in full and check its outcome |
| `npm run images:home` | Redraw the three pictures on the home page |
| `npm run images:contraction`<br>`npm run images:blood-flow` | Redraw the small pictures in the docs |
| `npm run benchmark` | Measure solver speed |
| `npm run report` | Rebuild the accuracy reports from the measured numbers |
| `npm run screenshots` | Retake the images in `docs/` (needs `npm run preview` running) |
| `npm run demo` | Remake the GIF at the top of this page (needs `npm run preview` running, and ffmpeg) |
| `npm run reference:electricity`<br>`npm run reference:contraction`<br>`npm run reference:blood-flow` | Recompute the Python references (first: `pip install -r scripts/requirements.txt`) |

## Deploy

The build is a folder of static files, so any static host works. `wrangler.jsonc` holds the settings for Cloudflare Workers:

| Setting | Value |
|---|---|
| Build command | `npm run build` |
| Deploy command | `npx wrangler deploy` |

## Further reading

- [Documentation index](docs/README.md)
- [Glossary](docs/glossary.md), for any word you do not know
