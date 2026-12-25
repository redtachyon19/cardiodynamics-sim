# Model

The Aliev–Panfilov two-variable model of cardiac excitation (Aliev and Panfilov 1996), isotropic and two-dimensional:

```text
du/dt = div(D grad u) - k u (u - a)(u - 1) - u v + I_stim
dv/dt = -(epsilon0 + mu1 v / (u + mu2)) (v + k u (u - a - 1))
n . (D grad u) = 0      at the sheet's edge and at insulating obstacles
u = v = 0               initially
```

| Symbol | Default | Accepted | Meaning |
|---|---|---|---|
| k | 8 | 4 to 12 | strength of the local reaction |
| a | 0.1 | 0.05 to 0.25 | middle root of the cubic term |
| epsilon0 | 0.01 | 0.002 to 0.05 | baseline recovery factor |
| mu1 | 0.2 | 0.05 to 0.4 | state-dependent recovery coefficient |
| mu2 | 0.3 | 0.1 to 1 | recovery denominator offset |
| D | 1 | 0 to 4 | coupling, model length² / model time |

The convention follows PMC8548304 as specified in the project brief. The article itself could not be opened from the development environment, so the equations and constants were taken from the brief and not checked against the published text.

`v` is local and does not diffuse. The stimulus enters the `u` equation only. No conversion to mV, ms or mm is defined.

The equations live in one file, `src/simulation/reaction.ts`, used by both the tissue and the single-cell solver.

## Where the equations themselves fail

If `u` stays above `1 + a`, the second factor of dv/dt is negative and `v` decreases below zero. Once `v < -epsilon0 (u + mu2) / mu1` the first factor changes sign and `v` diverges. This needs a strong, long stimulus or an extreme `mu1 / epsilon0`. SciPy shows the same divergence, so no timestep cures it. The accepted ranges (stimulus amplitude up to 3, duration up to 2) stay clear of it, and the engine stops with an explanation if a state leaves its limits.
