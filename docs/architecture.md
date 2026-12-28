# Architecture

[Documentation](README.md) / Architecture

## The main idea

Each simulation is a folder of its own, and inside it the physics does not depend on the interface. The only link between folders is that Contraction reuses the Electricity solver for its signal.

```mermaid
flowchart LR
  model[model<br>equations and solver] --> worker[worker<br>runs in the background]
  worker --> view[view<br>draws and controls]
  model --> tests[tests]
  model --> scripts[accuracy studies]
  shared[shared<br>charts, controls, colours] --> view
```

Because `model/` contains no browser code, the tests and studies run exactly the code that the app runs.

## What happens when you press Run

1. The view sends the settings to a **web worker**, a background thread, so the page stays responsive.
2. The worker advances the solver in short batches and sends back frames.
3. The view draws each frame on a canvas. React handles buttons and readouts only.

If your device is slow, playback slows down. The timestep, and so the result, never changes.

The worker and playback code for newer tabs is shared: `src/shared/simWorker.ts` and `src/shared/simClient.ts`. A new simulation supplies its solver, its settings and a drawing function.

## Rules the code follows

- Results are never adjusted to look better. If a solver leaves its valid range, it stops and says so.
- A value that cannot be measured is shown as a dash, never as a guess.
- Numbers in the accuracy reports are read from `results/`, not typed by hand.
- Nothing moves on screen unless a solver moved it.

## Tools

TypeScript, React, Vite, Vitest and Playwright. Charts use uPlot and equations use KaTeX. The fields are drawn directly with Canvas and WebGL. The independent references use Python with NumPy and SciPy, and scikit-fem for the contraction and blood flow references.
