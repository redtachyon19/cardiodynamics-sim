# Examples

- `configs/`: extra recipes to open with **Export > Open a recipe…**
  - `premature-32.json`: the premature preset with an interval at which the second pulse propagates.
  - `spiral-late-s2.json`: the spiral preset with the second stimulus too late for reentry.
- `results/`: measured outputs of `npm run validate`, `npm run presets:verify`, `npm run benchmark` and `scripts/verify_convergence.py`. The Methods page and `docs/VALIDATION.md` read these files.

The built-in presets are plain recipes in `src/simulation/presets/`.
