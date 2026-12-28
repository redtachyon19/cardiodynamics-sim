# Contraction

[Documentation](../README.md) / Contraction

How an electrical signal makes a sheet of muscle shorten.

![A wave crossing the sheet](images/wave.png)

- [In plain words](#in-plain-words)
- [What is on the screen](#what-is-on-the-screen)
- [The three experiments](#the-three-experiments)
- [The equations](#the-equations)
- [How they are solved](#how-they-are-solved)
- [What the model leaves out](#what-the-model-leaves-out)
- [Sources](#sources)

## In plain words

Muscle is made of fibres. When the electrical signal reaches a fibre, the fibre pulls. The sheet gets shorter along the fibres, wider across them, and thicker, because its volume stays the same.

To pump blood, the muscle has to pull **together** and then relax together. That makes timing as important as strength, and it is what this simulation shows best.

## What is on the screen

| Part | Meaning |
|---|---|
| Colours | The signal, the pull or the fibre length. Choose under *Explore further* |
| Short lines | The muscle fibres |
| Dashed square | The sheet at rest |
| **Shortening** | How much shorter the fibres are now, on average |
| **Squeeze** | How far the shortening went up and down during the last beat. This is the useful part |

| Control | What it does | Restarts? |
|---|---|---|
| Pulling strength | How hard fibres pull compared with how stiff the sheet is | No |
| Delay | How long the pull takes to follow the signal | No |
| Fibre direction | Turns the fibres | No |
| Held at | Leaves the sheet free, or holds one or both ends | Yes |

## The three experiments

| Experiment | | Squeeze |
|---|---|---|
| **All together**: every spot is excited at once | ![](images/together-frames.png) | **16.5%** |
| **Wave from the left**: the signal crosses the sheet | ![](images/wave-frames.png) | **2.8%** |
| **Spiral**: the signal circles and never stops | ![](images/spiral-frames.png) | **0.9%** |

The spiral pulls at least as hard *on average* as the others. But some part is always pulling while another relaxes, so the sheet as a whole hardly moves.

That is why a real heart has fast electrical wiring that excites the muscle almost at once, and why spiral-like rhythms are dangerous.

![The spiral experiment](images/spiral.png)

## The equations

**From signal to pull.** The pull `T` follows the signal `u` with a delay `τ`:

```math
\frac{dT}{dt} = \frac{T_{\max}\,u - T}{\tau}
```

The signal `u` comes from the [Electricity](../electricity/README.md) model.

**From pull to shape.** The sheet takes the shape with the least energy. The energy per area is

```math
W = \tfrac12\left(\mathbf F:\mathbf F + \frac{1}{J^2} - 3\right) + \tfrac{T}{2}\,|\mathbf F\,\mathbf f|^2
```

`F` describes how a spot is stretched and turned, `J` is its change in area, and `f` is the fibre direction. The first part is a rubber-like sheet that keeps its volume. The second is the active pull.

| Symbol | Default | Allowed | Meaning |
|---|---|---|---|
| `T_max` | 0.8 | 0 to 1.5 | Pulling strength, relative to the stiffness of the sheet |
| `τ` | 5 | 1 to 20 | Delay |
| Fibre angle | 0° | −90° to 90° | Measured from the horizontal |

**A useful exact answer.** If a free sheet pulls evenly, its fibres shorten to exactly `(1 + T)^(−1/3)` of their length. The code is tested against this.

## How they are solved

- The signal runs on 144 × 144 cells with the solver from the Electricity tab.
- The shape is found with 24 × 24 finite elements, every 0.25 time units, by Newton's method.
- Every step must lower the energy, and no element may turn inside out.
- There is no inertia. The sheet is always in balance.
- A free sheet has no fixed position, so it is kept centred. This does not change its shape.

The material is in [`material.ts`](../../src/contraction/model/material.ts), the shape solver in [`sheet.ts`](../../src/contraction/model/sheet.ts), and the link between signal and shape in [`engine.ts`](../../src/contraction/model/engine.ts).

How accurate this is: [accuracy report](validation.md).

## What the model leaves out

- It is a flat sheet, not a heart chamber. The squeeze is not an ejection fraction.
- All fibres point the same way. In a heart their direction turns through the wall.
- One delay replaces the calcium chemistry inside the cell.
- Stretching does not affect the signal or the pull. In real muscle it does.
- The sheet cannot wrinkle or bend out of its plane.
- The wave takes most of a beat to cross this sheet. In a healthy heart the signal spreads much faster relative to the beat, so *All together* is the closer picture.

## Sources

The idea of a signal driving tension in an elastic sheet follows M. P. Nash and A. V. Panfilov (2004), Electromechanical model of excitable tissue to study reentrant cardiac arrhythmias, *Progress in Biophysics and Molecular Biology* 85, 501–522. The equations here are a simpler version: one fixed delay, a neo-Hookean sheet, a pull along the fibres only, and no effect of stretch on the signal.
