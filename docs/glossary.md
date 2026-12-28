# Glossary

[Documentation](README.md) / Glossary

## General

| Word | Meaning |
|---|---|
| **Model** | A set of equations that stands in for the real thing |
| **Model units** | Numbers without real-world units. A model time of 26 is not 26 seconds |
| **Grid** | The small squares the tissue is divided into. More squares, more accuracy, slower |
| **Timestep** | How far time moves in one calculation |
| **Convergence** | The answer settling down as the grid and timestep get finer. If it does not, the solver is wrong |
| **Order** | How fast the error shrinks. Second order: half the spacing, a quarter of the error |
| **Preset** | A ready-made experiment |

## Electricity

| Word | Meaning |
|---|---|
| **Excitation, u** | How strongly a spot is firing: 0 at rest, about 1 when active |
| **Recovery, v** | How far a spot still is from being ready to fire again |
| **Refractory** | Not yet able to fire again |
| **Action potential** | One complete fire-and-recover cycle of a cell |
| **APD90** | How long an action potential lasts, measured to 90% recovery |
| **Coupling, D** | How easily the signal passes to neighbours |
| **Conduction block** | The signal stops because the tissue ahead is not ready |
| **Reentry** | The signal circles back and excites the same tissue again |
| **Spiral wave** | Reentry around a point in open tissue |
| **Phase singularity** | The point at the centre of a spiral |
| **Isochrone** | A line joining spots that fired at the same time |
| **Virtual lead** | A signal calculated from the whole sheet, as two electrodes above it would sense it. Not an ECG |
