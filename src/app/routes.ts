export const SIMS = [
  { id: 'electricity', name: 'Electricity', pages: [['tissue', 'Tissue'], ['cell', 'Single cell'], ['compare', 'Compare'], ['methods', 'Methods']] },
  { id: 'contraction', name: 'Contraction', pages: [['simulation', 'Simulation'], ['methods', 'Methods']] },
  { id: 'blood-flow', name: 'Blood flow', pages: [['simulation', 'Simulation'], ['methods', 'Methods']] },
] as const satisfies readonly { id: string; name: string; pages: readonly (readonly [string, string])[] }[];

export type SimId = (typeof SIMS)[number]['id'];
export interface Route { sim: SimId | null; page: string; arg?: string }

export function parseRoute(hash: string): Route {
  const [first, second, arg] = hash.replace(/^#\/?/, '').split('/');
  const sim = SIMS.find((s) => s.id === first);
  if (!sim) return { sim: null, page: 'home' };
  const pages: readonly (readonly [string, string])[] = sim.pages;
  return { sim: sim.id, page: (pages.find(([id]) => id === second) ?? pages[0] ?? [''])[0], arg };
}
