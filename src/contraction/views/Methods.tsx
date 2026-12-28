import results from '../../../results/contraction/validation.json';
import { Eq, M, MethodsPage, order, sci, Table } from '../../shared/prose.tsx';
import { percent } from '../../shared/format.ts';
import { EXPERIMENTS } from '../model/experiments.ts';

const SECTIONS = [['idea', 'The idea'], ['pull', 'From signal to pull'], ['shape', 'From pull to shape'], ['solving', 'Solving it'], ['result', 'What it shows'], ['accuracy', 'Accuracy'], ['limits', 'Limitations'], ['sources', 'Sources']] as const;

export default function Methods() {
  const app = Math.max(results.free.app, results.left.app);
  return (
    <MethodsPage title="Contraction: methods and accuracy" sections={SECTIONS}>
      <section id="idea">
        <p>An electrical signal tells muscle to pull. This simulation takes the signal from the Electricity model, turns it into a pull along the muscle fibres, and works out the shape the sheet takes.</p>
      </section>
      <section id="pull"><h2>From signal to pull</h2>
        <p>The pull <M>T</M> follows the signal <M>u</M> with a delay <M>{String.raw`\tau`}</M>, up to a strength <M>{String.raw`T_{max}`}</M>:</p>
        <Eq label="dT/dt = (Tmax u - T) / tau" tex={String.raw`\frac{dT}{dt}=\frac{T_{max}\,u-T}{\tau}`} />
        <p>In a real cell, calcium makes this link. Here one equation stands in for it. <M>T</M> is measured relative to the stiffness of the sheet, so 1 means as strong as the sheet is stiff.</p>
      </section>
      <section id="shape"><h2>From pull to shape</h2>
        <p>The sheet is thin, elastic and keeps its volume: if it gets smaller, it gets thicker. Its stored energy per area is</p>
        <Eq label="W = half (F:F + 1/J squared - 3) + T/2 |F f|^2" tex={String.raw`W=\tfrac12\left(\mathbf F\!:\!\mathbf F+\frac1{J^2}-3\right)+\tfrac{T}{2}\,|\mathbf F\,\mathbf f|^2,\qquad J=\det\mathbf F`} />
        <p><M>{String.raw`\mathbf F`}</M> says how each spot is stretched and turned, and <M>{String.raw`\mathbf f`}</M> is the fibre direction. The first part is a rubber-like sheet (neo-Hookean). The second is the active pull. At every moment the sheet takes the shape that balances all forces.</p>
        <p>For an even pull on a free sheet the answer is known exactly. Fibres shorten to</p>
        <Eq label="lambda = (1 + T) to the minus one third" tex={String.raw`\lambda=(1+T)^{-1/3}`} />
      </section>
      <section id="solving"><h2>Solving it</h2>
        <ul>
          <li>The signal is computed on 144 × 144 cells by the same solver as the Electricity tab.</li>
          <li>The shape uses 24 × 24 finite elements and is solved every 0.25 time units with Newton's method. Each step must lower the energy, and no element may turn inside out.</li>
          <li>Inertia is ignored: the sheet is always in balance.</li>
        </ul>
      </section>
      <section id="result"><h2>What it shows</h2>
        <p>The squeeze is the swing in fibre shortening over one beat, with the default settings, between t = 240 and 300:</p>
        <Table head={['Experiment', 'Least', 'Most', 'Squeeze', 'Average pull']} rows={results.squeeze.map((r) => [EXPERIMENTS.find((e) => e.id === r.experiment)!.name, percent(r.least), percent(r.most), percent(r.swing), r.tension.toFixed(2)])} />
        <p>The spiral pulls as hard on average as the others, but different parts pull at different times, so the sheet hardly squeezes. Timing matters as much as strength. This is why a heart needs fast wiring that excites all of its muscle almost at once.</p>
      </section>
      <section id="accuracy"><h2>Accuracy</h2>
        <Table head={['Check', 'Largest difference']} rows={[
          ['Free sheet, even pull, against the exact formula', sci(Math.max(...results.uniform.map((r) => r.error)))],
          ['Sheet held at both ends: force on the ends against the exact value T', sci(Math.max(...results.held.map((r) => r.error)))],
          ['Uneven pull, against a separate Python finite element solver, at the mesh used here', `${(100 * app).toFixed(2)}% of the sheet's width`],
        ]} />
        <p>Error against the Python solver as the mesh gets finer. It should fall about fourfold each time for the free sheet, order 2. The held sheet has sharp corners, which lowers the order.</p>
        <Table head={['Elements', 'Free sheet', 'Order', 'Held at the left', 'Order']} rows={results.free.rows.map((r, i) => [`${r.n} × ${r.n}`, sci(r.error), order(r.order), sci(results.left.rows[i].error), order(results.left.rows[i].order)])} />
        <p>Peak shortening in the wave experiment is {results.mesh.map((r) => `${(100 * r.peak).toFixed(2)}% with ${r.elements}`).join(', ')} elements per side.</p>
      </section>
      <section id="limits"><h2>Limitations</h2>
        <ul>
          <li>A flat sheet, not a heart chamber. The squeeze is not an ejection fraction.</li>
          <li>One fibre direction. In a heart it turns through the wall.</li>
          <li>Stretching does not change the signal or the pull. In real muscle it does.</li>
          <li>The sheet cannot wrinkle or bend out of its plane.</li>
          <li>The wave needs most of a beat to cross this sheet. In a healthy heart the signal spreads much faster relative to the beat, closer to "All together".</li>
          <li>All values are in model units. None can be read as pressure or force in a patient.</li>
        </ul>
      </section>
      <section id="sources"><h2>Sources</h2>
        <p>The approach, a signal that drives active tension in an elastic sheet, follows M. P. Nash and A. V. Panfilov (2004), Electromechanical model of excitable tissue to study reentrant cardiac arrhythmias, <i>Progress in Biophysics and Molecular Biology</i> 85, 501–522. The equations here are simpler: a single delay, a neo-Hookean sheet, a pull along the fibres only, and no effect of stretch on the signal.</p>
      </section>
    </MethodsPage>
  );
}
