# Blood flow

[Documentation](../README.md) / Blood flow

What happens to blood when an artery gets narrower.

![A severe narrowing](images/severe.png)

- [In plain words](#in-plain-words)
- [What is on the screen](#what-is-on-the-screen)
- [The four experiments](#the-four-experiments)
- [The equations](#the-equations)
- [How they are solved](#how-they-are-solved)
- [What the model leaves out](#what-the-model-leaves-out)
- [Sources](#sources)

## In plain words

In a healthy artery blood moves fastest in the middle and stands still at the wall. Now squeeze the artery to half its width. Three things happen:

1. **Blood speeds up.** The same amount has to pass through a quarter of the area.
2. **It costs more pressure.** Pushing the blood through takes about seven times as much, over the stretch measured here.
3. **The flow comes off the wall.** Behind the narrowing a fast jet keeps going straight, and the blood beside it runs slowly *backwards*.

At the narrowing, blood rubs on the wall over twenty times as hard as in a healthy artery. Just behind it the rubbing is weak and points the wrong way.

## What is on the screen

| Part | Meaning |
|---|---|
| Colours | Speed. 1 is the average speed in the healthy artery |
| White dashes | Particles carried along by the computed flow |
| Amber hatching | Blood running backwards |
| Upper graph | Rubbing force on the wall, lined up with the artery above it |
| Lower graph | Pressure along the middle |
| **Pressure loss** | Pressure used up between 2 and 16 radii, compared with a healthy artery |
| **Backward zone** | Length of wall with backward flow, in radii |

*Streamlines* replaces the particles with the lines that blood follows. Closed loops are blood going round and round:

![Streamlines behind the narrowing](images/streamlines.png)

| Control | What it does |
|---|---|
| Narrowing | Share of the width that is lost, up to 50% |
| Length of the narrowing | From short and abrupt to long and gentle |
| Reynolds number | How strongly blood keeps going, compared with how strongly it sticks |
| Pulse | How far the flow rises and falls with each beat |
| Length of a beat | In model time |

Every change starts a new run. The first moments show the flow settling in.

## The four experiments

Compared with a healthy artery at the same average flow:

| Experiment | Top speed | Pressure loss | Wall force | Backward zone |
|---|---|---|---|---|
| **Healthy artery** | 2.0 | 1.0 | 1.0 | none |
| **Mild narrowing**, 30% | 2.9 | 1.8 | 6.6 | 1.2 radii |
| **Severe narrowing**, 50% | 5.1 | 7.1 | 22.7 | 9.5 radii |
| **Pulsing flow**, 50% | 2.3 to 7.7 | 0.5 to 17.0 | 6.4 to 44.4 | 1.7 to 23.5 radii |

Going from 30% to 50% is a small step in width, but it makes the extra pressure loss about seven times larger.

With a pulse, the backward zone grows and shrinks during each beat. These are four moments of one beat, from strongest flow through to weakest and back:

![Four moments of a beat](images/pulse-frames.png)

## The equations

Blood follows the **Navier–Stokes equations**. They say that blood changes speed because of pressure and friction, and that none is lost on the way:

```math
\frac{\partial \mathbf u}{\partial t} + (\mathbf u\cdot\nabla)\mathbf u = -\nabla p + \nu\nabla^2\mathbf u, \qquad \nabla\cdot\mathbf u = 0
```

The flow is the same all the way round the artery, so two quantities describe it: the stream function `ψ`, whose lines blood follows, and `Ω`, the local spin divided by the distance `r` from the middle.

```math
\frac{\partial \Omega}{\partial t} + u\,\Omega_x + v\,\Omega_r = \nu\left(\Omega_{xx} + \Omega_{rr} + \tfrac{3}{r}\Omega_r\right)
```

```math
\psi_{xx} + \psi_{rr} - \tfrac1r\psi_r = -r^2\,\Omega, \qquad u = \frac{\psi_r}{r}, \quad v = -\frac{\psi_x}{r}
```

| Symbol | Meaning |
|---|---|
| `u`, `v` | Speed along and across the artery |
| `p` | Pressure |
| `ν` | Stickiness (viscosity). It equals 2 / Reynolds number here |

Lengths are in radii of the healthy artery and speeds in its average speed.

**Exact answers.** For a straight tube, steady flow is a parabola, and pulsing flow has a solution found by Womersley. The code is tested against both.

## How they are solved

- The grid has 260 cells along the artery and 24 from the middle to the wall. It bends to follow the narrowing.
- Time steps are second order, and their size is chosen to stay stable.
- The equation for `ψ` is solved directly at every step.
- Pressure is worked out from speed and friction along the middle.

The artery's shape is in [`artery.ts`](../../src/blood-flow/model/artery.ts), the flow solver in [`solver.ts`](../../src/blood-flow/model/solver.ts), and the measurements in [`engine.ts`](../../src/blood-flow/model/engine.ts).

How accurate this is: [accuracy report](validation.md).

## What the model leaves out

- The wall is stiff. Real arteries stretch with each beat.
- The flow is the same all the way round, so it cannot become turbulent or swing to one side. Behind a severe narrowing, real flow can do both. That is why the narrowing and the Reynolds number are limited.
- Blood is treated as a simple fluid. Real blood gets thinner when it is sheared faster.
- The same amount of blood is pushed through however narrow the artery is. In a body, the flow would drop.
- The artery is straight, without branches, and the pulse is a simple sine wave.
- All values are relative. None can be used to judge a real artery.

## Sources

The exact solution for pulsing flow is from J. R. Womersley (1955), Method for the calculation of velocity, rate of flow and viscous drag in arteries when the pressure gradient is known, *Journal of Physiology* 127, 553–563. The shape of the narrowing and its settings are choices made for this project.
