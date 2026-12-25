import type { ExperimentConfig } from '../types.ts';
import planar from './planar.json' with { type: 'json' };
import paced from './paced.json' with { type: 'json' };
import premature from './premature.json' with { type: 'json' };
import obstacle from './obstacle.json' with { type: 'json' };
import slowRegion from './slow-region.json' with { type: 'json' };
import spiral from './spiral.json' with { type: 'json' };
import pinned from './pinned.json' with { type: 'json' };
import texture from './texture.json' with { type: 'json' };

/** Every preset is a plain recipe. Verified outcomes: docs/VALIDATION.md. */
export const PRESETS = [
  planar, paced, premature, obstacle, slowRegion, spiral, pinned, texture,
] as unknown as ExperimentConfig[];

export function presetById(id: string): ExperimentConfig {
  const p = PRESETS.find((q) => q.id === id);
  if (!p) throw new RangeError(`Unknown preset "${id}".`);
  return structuredClone(p);
}
