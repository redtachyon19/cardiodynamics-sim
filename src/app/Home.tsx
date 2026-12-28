import type { SimId } from './routes.ts';

const CARDS: { id: SimId; step: string; title: string; text: string; physics: string; ready: boolean }[] = [
  { id: 'electricity', step: 'The signal', title: 'Electricity', ready: true, physics: 'Reaction–diffusion',
    text: 'An electrical wave spreads from cell to cell and tells the muscle to contract. Block it, slow it down, or turn it into a spiral.' },
  { id: 'contraction', step: 'The squeeze', title: 'Contraction', ready: true, physics: 'Nonlinear elasticity',
    text: 'The signal makes muscle fibres pull, and the sheet shortens and thickens. See why a spiral stops it from squeezing properly.' },
  { id: 'blood-flow', step: 'The flow', title: 'Blood flow', ready: false, physics: 'Navier–Stokes',
    text: 'Blood moves through an artery. Narrow it and see what happens to speed, pressure and the force on the wall.' },
];

export function Home() {
  return (
    <div className="home page">
      <h1>Three simulations of how a heart works</h1>
      <p className="lede">A heartbeat is a chain: an electrical signal makes muscle squeeze, and the squeeze moves blood. Each tab solves the equations for one link, live in your browser.</p>
      <ol className="cards">
        {CARDS.map((c) => (
          <li key={c.id}>
            <a href={`#/${c.id}`}>
              {c.ready && <img src={`./home/${c.id}.png`} alt="" width="960" height="600" />}
              <span className="step">{c.step}</span>
              <h2>{c.title}</h2>
              <p>{c.text}</p>
              <small>{c.physics}{!c.ready && '. Not built yet'}</small>
            </a>
          </li>
        ))}
      </ol>
      <p className="hint">These are three separate models, not one connected heart. Each can be read, changed and checked on its own.</p>
    </div>
  );
}
