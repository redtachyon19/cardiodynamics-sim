import { lazy, Suspense, useEffect, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import { ExportMenu } from './components/ExportMenu.tsx';
import { presetById } from './model/presets/index.ts';
import { LabController } from './state/lab.ts';
import { Tissue } from './views/Tissue.tsx';

const SingleCell = lazy(() => import('./views/SingleCell.tsx'));
const Compare = lazy(() => import('./views/Compare.tsx'));
const Methods = lazy(() => import('./views/Methods.tsx'));

let shared: LabController | null = null;

function controller(page: string, arg?: string): LabController {
  if (!shared) {
    shared = new LabController();
    let config = presetById('planar');
    try { if (arg) config = presetById(arg); } catch { }
    shared.load(config, page === 'tissue' && !matchMedia('(prefers-reduced-motion: reduce)').matches);
  }
  return shared;
}

export default function Electricity({ page, arg }: { page: string; arg?: string }) {
  const ctrl = controller(page, arg);
  const s = useSyncExternalStore(ctrl.onState, ctrl.getState);
  const pause = () => { if (ctrl.getState().state === 'running') ctrl.pause(); };
  useEffect(() => { if (page !== 'tissue') pause(); }, [page]);
  useEffect(() => pause, []);
  return (
    <>
      {page === 'tissue' && createPortal(<ExportMenu ctrl={ctrl} s={s} />, document.getElementById('top-right')!)}
      {page === 'tissue' ? <Tissue ctrl={ctrl} s={s} /> : (
        <Suspense fallback={<p className="loading">Loading…</p>}>
          {page === 'cell' && <SingleCell />}
          {page === 'compare' && <Compare current={s.run?.config ?? null} />}
          {page === 'methods' && <Methods />}
        </Suspense>
      )}
    </>
  );
}
