# Limitations

**Scientific**

- Two variables replace detailed ion channels, pumps and calcium handling. The model is phenomenological and was developed from canine data.
- The sheet is flat, isotropic and two-dimensional: no fibres, no wall thickness, no anatomy.
- There is no contraction, blood flow, pacemaker, conduction system or torso.
- Reduced coupling is a mathematical abstraction, not a model of fibrosis or ischaemia.
- The virtual lead is an unscaled projection of model sources. It is not an ECG and cannot be read as one.
- Reentry results hold for the documented geometry, stimuli and parameters. They say nothing about arrhythmia risk.

**Numerical**

- Forward Euler is first order in time. Planar speed at the preset resolutions is low by up to about 1.6% (see VALIDATION.md).
- Obstacle edges are staircases of whole cells. The effect of this on wavefront curvature has not been studied.
- Speed is quantized by the probe cells and is a planar-axis estimate only.
- Free spiral cores drift. Their exact path depends on grid and timestep even though the period agrees closely.
- Results are bit-reproducible within one JavaScript engine and machine type; agreement across engines is expected but was not tested.

**Product**

- 256² runs at roughly 6 model-time units per second per thread on the 2.3 GHz test machine, so a high playback setting may not be reached.
- Replay shows stored frames (up to 160 per run), not every step. The first-activation map is exact.
- Recipes repeat a run from t = 0. There is no checkpoint export.
- Tested in Chromium only.
