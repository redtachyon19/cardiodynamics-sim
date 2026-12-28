# Numerical methods

**Grid.** Square, cell-centred, spacing h. Index `j * nx + i`, x to the right, y upwards, origin at the lower-left corner. A cell belongs to a region if its centre does. Only renderers flip rows.

**Diffusion.** Conservative nearest-neighbour fluxes with harmonic face couplings (`src/simulation/diffusion.ts`). Conductances are computed once per geometry. Faces at the domain edge or next to an insulator are zero.

**Time.** Explicit forward Euler with double buffering in Float64. The timestep is

```text
dt <= min(requested, 0.8 / max_i sum_j D_ij / h², 0.02)
```

rounded down so that the sampling interval (0.1) is a whole number of steps. Runs with different dt can therefore be compared at identical model times. Time is always `stepCount * dt`. The reaction cap of 0.02 was tested at all 32 corners of the accepted parameter box with the strongest permitted stimulus, for D = 0, 1 and 4 (`tests/numerical/stability.test.ts`).

**Stimulus.** Source strength is the average over each step, so amplitude × duration is delivered exactly for every dt.

**Obstacles.** Non-tissue cells have zero conductance, take no stimulus and hold u = v = 0, for which the reaction terms vanish.

**Errors.** State variables are never clamped. A state outside its limits (including NaN) stops the run and reports time, place and values.

**Edits.** Between two complete steps only. Geometry, parameters, grid and scheduled stimuli start a new run. Added stimuli, probe moves and electrode moves apply to the current run and are logged with their model time. A moved probe or electrode loses its earlier trace, because that trace belongs to the old position.

**Worker.** Batches of up to 14 ms, frames at up to 30 per second. If a device cannot keep up with the requested speed, playback slows; the timestep never changes. Traces are sampled inside the solver loop and do not depend on rendered frames. Hidden tabs pause.

**Measurements.** Activation is the first upward crossing of the threshold, interpolated in the step. Speed uses the centres of the sampled cells and is withheld if the tissue between the probes is not uniform or they are not aligned. APD90 runs between the crossings of `u_rest + 0.1 (u_peak - u_rest)` on the trace sampled every 0.1.

**Virtual lead.** `S = h² sum_i (1/r_B - 1/r_A) L(u)_i`, evaluated from the sampled state with the solver's own operator.

**Phase singularities.** `atan2((v - 1)/2, u - 0.5)`, wrapped differences around 2 × 2 cells. Cells next to obstacles are skipped, and same-sign hits within 2 length units are merged.
