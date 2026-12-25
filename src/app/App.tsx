import { lazy, Suspense, useEffect, useState, useSyncExternalStore } from 'react';
import { LabController } from '../state/lab.ts';
import { presetById } from '../simulation/presets/index.ts';
import { Lab } from '../views/Lab.tsx';
import { ExportMenu } from '../components/ExportMenu.tsx';
import { SPIRAL } from './spiralPath.ts';

const CellLab = lazy(() => import('../views/CellLab.tsx'));
const Analysis = lazy(() => import('../views/Analysis.tsx'));
const Methods = lazy(() => import('../views/Methods.tsx'));

const ROUTES = [
  ['lab', 'Tissue'],
  ['cell', 'Single cell'],
  ['compare', 'Compare'],
  ['methods', 'Methods'],
] as const;
type Route = (typeof ROUTES)[number][0];

// #/lab/spiral opens the lab on a given preset.
const parse = (): { route: Route; arg?: string } => {
  const [r, arg] = location.hash.replace(/^#\/?/, '').split('/');
  return { route: ROUTES.find(([id]) => id === r)?.[0] ?? 'lab', arg };
};

let shared: LabController | null = null;
function controller(): LabController {
  if (!shared) {
    shared = new LabController();
    const { route, arg } = parse();
    let config = presetById('planar');
    try { if (route === 'lab' && arg) config = presetById(arg); } catch { /* unknown preset: keep the default */ }
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    shared.load(config, route === 'lab' && !still);
  }
  return shared;
}

export function App() {
  const ctrl = controller();
  const s = useSyncExternalStore(ctrl.onState, ctrl.getState);
  const [{ route }, setRoute] = useState(parse);
  useEffect(() => {
    const f = () => setRoute(parse());
    addEventListener('hashchange', f);
    return () => removeEventListener('hashchange', f);
  }, []);
  useEffect(() => {
    if (route !== 'lab' && ctrl.getState().state === 'running') ctrl.pause();
    window.scrollTo(0, 0);
  }, [route, ctrl]);

  return (
    <div className={`app app-${route}`}>
      <a className="skip" href="#main" onClick={(e) => { e.preventDefault(); document.getElementById('main')?.focus(); }}>Skip to content</a>
      <header className="top">
        <a className="brand" href="#/lab">
          <svg viewBox="0 0 32 32" width="24" height="24" aria-hidden="true">
            <path d={SPIRAL} fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
          </svg>
          <span>Cardiac Dynamics Lab</span>
        </a>
        <nav aria-label="Views">
          {ROUTES.map(([id, label]) => (
            <a key={id} href={`#/${id}`} aria-current={route === id ? 'page' : undefined}>{label}</a>
          ))}
        </nav>
        {route === 'lab' && <div className="top-right"><ExportMenu ctrl={ctrl} s={s} /></div>}
      </header>
      <main id="main" tabIndex={-1}>
        {route === 'lab' ? <Lab ctrl={ctrl} s={s} /> : (
          <Suspense fallback={<p className="loading">Loading…</p>}>
            {route === 'cell' && <CellLab />}
            {route === 'compare' && <Analysis current={s.run?.config ?? null} />}
            {route === 'methods' && <Methods />}
          </Suspense>
        )}
      </main>
      <footer className="model-card">
        Educational computational model. Not validated for clinical use. All quantities are in normalized model units.
      </footer>
    </div>
  );
}
