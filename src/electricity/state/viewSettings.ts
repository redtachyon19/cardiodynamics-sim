import type { ColorMapName } from '../../shared/colorMaps.ts';
import type { FieldKind, Overlays } from '../rendering/fieldRenderer.ts';

export type Tool = 'inspect' | 'stimulate' | 'probe' | 'obstacle' | 'slow';

export interface ViewSettings {
  field: FieldKind;
  surface: boolean;
  colorMap: ColorMapName;
  overlays: Overlays;
  tool: Tool;
}

let value: ViewSettings = {
  field: 'u', surface: false, colorMap: 'ember', tool: 'inspect',
  overlays: { front: true, earlier: true, tips: true, recovery: false, isochrones: true, probes: true, electrodes: false, stimuli: true },
};
const subs = new Set<() => void>();

export const viewSettings = {
  get: () => value,
  set: (p: Partial<ViewSettings>) => { value = { ...value, ...p }; subs.forEach((f) => f()); },
  subscribe: (f: () => void) => { subs.add(f); return () => void subs.delete(f); },
};
