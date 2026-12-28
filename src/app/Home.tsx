import { lazy, Suspense } from 'react';

const Formula = lazy(() => import('../shared/prose.tsx').then(({ M }) => ({ default: M })));

const SIMS = [
  {
    link: 'electricity/tissue/spiral', image: 'electricity', title: 'Electricity', seen: 'A square of heart tissue. Red is firing, blue is recovering.',
    question: 'How does the signal spread, and how does it get stuck in a spiral?',
    tex: String.raw`\dfrac{\partial u}{\partial t} = D\,\nabla^2 u - k\,u\,(u - a)(u - 1) - u\,v`,
  },
  {
    link: 'contraction/simulation/wave', image: 'contraction', title: 'Contraction', seen: 'A sheet of muscle, squeezed as the red signal passes.',
    question: 'How does the signal make muscle shorten, and why does timing matter?',
    tex: String.raw`\dfrac{dT}{dt} = \dfrac{T_{\max}\,u - T}{\tau}`,
  },
  {
    link: 'blood-flow/simulation/severe', image: 'blood-flow', title: 'Blood flow', seen: 'A narrowed artery cut open. Red is fast, blue runs backwards.',
    question: 'What happens to blood when an artery gets narrower?',
    tex: String.raw`\dfrac{\partial \mathbf{u}}{\partial t} + (\mathbf{u}\cdot\nabla)\,\mathbf{u} = -\nabla p + \nu\,\nabla^2 \mathbf{u}`,
  },
];

export function Home() {
  return (
    <div className="home page">
      <header>
        <h1>Three heart simulations that run in your browser</h1>
        <p>They cover the electrical signal, the muscle it makes contract, and blood passing a narrowed artery. Each one is checked against a separate solver written in Python.</p>
      </header>
      <ul className="cards">
        {SIMS.map((s) => (
          <li key={s.title}>
            <a href={`#/${s.link}`}>
              <img src={`./home/${s.image}.svg`} alt="" />
              <p className="seen">{s.seen}</p>
              <h2>{s.title}</h2>
              <p className="question">{s.question}</p>
              <div className="formula"><Suspense fallback={null}><Formula>{s.tex}</Formula></Suspense></div>
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}
