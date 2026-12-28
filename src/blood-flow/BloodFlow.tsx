import { lazy, Suspense, useEffect } from 'react';
import { SimClient, wantsMotion } from '../shared/simClient.ts';
import type { Sample } from './model/engine.ts';
import { DEFAULTS, EXPERIMENTS, type FlowSettings } from './model/experiments.ts';
import { Simulation } from './views/Simulation.tsx';
import type { FlowFrame } from './worker/protocol.ts';

const Methods = lazy(() => import('./views/Methods.tsx'));

export type Client = SimClient<FlowSettings, FlowFrame, Sample>;
let shared: Client | null = null;

function client(autoRun: boolean, arg?: string): Client {
  if (!shared) {
    shared = new SimClient(new Worker(new URL('./worker/worker.ts', import.meta.url), { type: 'module' }), DEFAULTS, 1);
    shared.start(EXPERIMENTS.find((e) => e.id === arg)?.settings ?? DEFAULTS, autoRun && wantsMotion());
  }
  return shared;
}

export default function BloodFlow({ page, arg }: { page: string; arg?: string }) {
  const sim = client(page === 'simulation', arg);
  useEffect(() => {
    const chosen = EXPERIMENTS.find((e) => e.id === arg)?.settings;
    if (page === 'simulation' && chosen && sim.settings.experiment !== chosen.experiment) sim.start(chosen, wantsMotion());
  }, [sim, page, arg]);
  useEffect(() => () => { if (sim.getView().state === 'running') sim.pause(); }, [sim, page]);
  return page === 'methods' ? <Suspense fallback={<p className="loading">Loading…</p>}><Methods /></Suspense> : <Simulation client={sim} />;
}
