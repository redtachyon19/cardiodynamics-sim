import { lazy, Suspense, useEffect, useState } from 'react';
import { Home } from './Home.tsx';
import { parseRoute, SIMS } from './routes.ts';
import { SPIRAL } from './spiralPath.ts';

const Electricity = lazy(() => import('../electricity/Electricity.tsx'));
const Contraction = lazy(() => import('../contraction/Contraction.tsx'));

export function App() {
  const [route, setRoute] = useState(() => parseRoute(location.hash));
  useEffect(() => {
    const f = () => setRoute(parseRoute(location.hash));
    addEventListener('hashchange', f);
    return () => removeEventListener('hashchange', f);
  }, []);
  useEffect(() => { window.scrollTo(0, 0); }, [route.sim, route.page]);
  const sim = SIMS.find((s) => s.id === route.sim);
  const pages: readonly (readonly [string, string])[] = sim?.pages ?? [];

  return (
    <div className={`app ${pages[0]?.[0] === route.page ? 'app-full' : ''}`}>
      <a className="skip" href="#main" onClick={(e) => { e.preventDefault(); document.getElementById('main')?.focus(); }}>Skip to content</a>
      <header className="top">
        <a className="brand" href="#/">
          <svg viewBox="0 0 32 32" width="24" height="24" aria-hidden="true">
            <path d={SPIRAL} fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
          </svg>
          <span>Cardiodynamics Sim</span>
        </a>
        <nav className="sims" aria-label="Simulations">
          {SIMS.map((s) => <a key={s.id} href={`#/${s.id}`} aria-current={route.sim === s.id ? 'true' : undefined}>{s.name}</a>)}
        </nav>
        <div className="top-right" id="top-right">
          {pages.length > 0 && (
            <nav className="pages" aria-label={`${sim!.name} pages`}>
              {pages.map(([id, label]) => <a key={id} href={`#/${sim!.id}/${id}`} aria-current={route.page === id ? 'page' : undefined}>{label}</a>)}
            </nav>
          )}
        </div>
      </header>
      <main id="main" tabIndex={-1}>
        {route.sim === null && <Home />}
        <Suspense fallback={<p className="loading">Loading…</p>}>
          {route.sim === 'electricity' && <Electricity page={route.page} arg={route.arg} />}
          {route.sim === 'contraction' && <Contraction page={route.page} arg={route.arg} />}
        </Suspense>
        {route.sim === 'blood-flow' && (
          <div className="page empty-sim"><h1>{sim!.name}</h1><p className="lede">This simulation is not built yet.</p><a href="#/electricity">Open Electricity</a></div>
        )}
      </main>
      <footer className="model-card">Educational models in simplified units. Not for medical use.</footer>
    </div>
  );
}
