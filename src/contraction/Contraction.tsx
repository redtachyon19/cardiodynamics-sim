import { lazy, Suspense, useEffect } from 'react';
import { SimClient, wantsMotion } from '../shared/simClient.ts';
import { DEFAULTS, EXPERIMENTS, type ContractionSettings } from './model/experiments.ts';
import type { Sample } from './model/engine.ts';
import { Simulation } from './views/Simulation.tsx';
import type { ContractionFrame } from './worker/protocol.ts';

const Methods = lazy(() => import('./views/Methods.tsx'));

export type Client = SimClient<ContractionSettings, ContractionFrame, Sample>;
let shared: Client | null = null;

function client(autoRun: boolean, arg?: string): Client {
  if (!shared) {
    shared = new SimClient(new Worker(new URL('./worker/worker.ts', import.meta.url), { type: 'module' }), DEFAULTS, 8);
    const experiment = EXPERIMENTS.find((e) => e.id === arg)?.id ?? DEFAULTS.experiment;
    shared.start({ ...DEFAULTS, experiment }, autoRun && wantsMotion());
  }
  return shared;
}

export default function Contraction({ page, arg }: { page: string; arg?: string }) {
  const sim = client(page === 'simulation', arg);
  useEffect(() => {
    const chosen = EXPERIMENTS.find((e) => e.id === arg)?.id;
    if (page === 'simulation' && chosen && sim.settings.experiment !== chosen) sim.start({ ...sim.settings, experiment: chosen }, wantsMotion());
  }, [sim, page, arg]);
  useEffect(() => () => { if (sim.getView().state === 'running') sim.pause(); }, [sim, page]);
  return page === 'methods' ? <Suspense fallback={<p className="loading">Loading…</p>}><Methods /></Suspense> : <Simulation client={sim} />;
}
