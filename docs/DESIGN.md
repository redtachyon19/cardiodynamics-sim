# Design notes

**The field is the instrument.** At 1280 × 800 the sheet is the largest element; measurements sit beside it so that a wave can be followed in space and time together.

**Colour.** Excitation uses mako, starting at 12% of its range so that resting tissue differs from the page. Recovery uses rocket, activation time viridis and coupling cividis, so a glance tells which quantity is shown. All are published perceptually uniform maps, checked for monotonic lightness in `tests/unit/visualization.test.ts`. Scales for u and v are fixed. Obstacles are hatched and unactivated tissue is flat grey, so neither can be mistaken for a value. Probe colours were checked for colour-vision separation on the panel colour and are paired with shapes.

**Nothing decorative is animated.** Everything that moves is solver output. With reduced motion requested, the lab starts paused.

**Architecture.** `simulation/` and `analysis/` know nothing about React, canvas or workers and run headless in Node. `state/lab.ts` owns the worker, traces and replay. Frames go to canvases imperatively; React receives a small summary about six times a second. The live view, the comparison view and PNG export share one drawing function.

**Tools.** React, uPlot for traces, KaTeX for equations. The field, contours and 3D surface are drawn directly with Canvas 2D and WebGL2.
