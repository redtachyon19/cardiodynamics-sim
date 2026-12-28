import type { ReactNode } from 'react';
import type { SimId } from './routes.ts';

const SIMS: { id: SimId; title: string; question: string; equation: ReactNode }[] = [
  { id: 'electricity', title: 'Electricity', question: 'How does the signal spread, and how does it get stuck in a spiral?', equation: <>∂u/∂t = D∇²u − ku(u − a)(u − 1) − uv</> },
  { id: 'contraction', title: 'Contraction', question: 'How does the signal make muscle shorten, and why does timing matter?', equation: <>dT/dt = (T<sub>max</sub> u − T) / τ</> },
  { id: 'blood-flow', title: 'Blood flow', question: 'What happens to blood when an artery gets narrower?', equation: <>∂u/∂t + (u·∇)u = −∇p + ν∇²u</> },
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
          <li key={s.id} className={s.id}>
            <a href={`#/${s.id}`}>
              <span className="picture"><img src={`./home/${s.id}.svg`} alt="" /></span>
              <h2>{s.title}</h2>
              <p>{s.question}</p>
              <small>{s.equation}</small>
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}
