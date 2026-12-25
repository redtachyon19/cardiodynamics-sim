/** Display choices. They never influence the computation. */
import type { ColorMapName } from '../visualization/colorMaps.ts';
import type { FieldKind, Overlays } from '../visualization/fieldRenderer.ts';

export type Tool = 'inspect' | 'stimulate' | 'probe' | 'obstacle' | 'slow';

export interface ViewSettings {
  field: FieldKind;
  surface: boolean;
  colorMap: ColorMapName;
  overlays: Overlays;
  tool: Tool;
}

let value: ViewSettings = {
  field: 'u', surface: false, colorMap: 'mako', tool: 'inspect',
  overlays: { front: true, recovery: false, isochrones: true, probes: true, electrodes: true, stimuli: true, tips: false },
};
const subs = new Set<() => void>();

export const viewSettings = {
  get: () => value,
  set: (p: Partial<ViewSettings>) => { value = { ...value, ...p }; subs.forEach((f) => f()); },
  subscribe: (f: () => void) => { subs.add(f); return () => void subs.delete(f); },
};
