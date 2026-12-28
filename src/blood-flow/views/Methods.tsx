import results from '../../../results/blood-flow/validation.json';
import { percent } from '../../shared/format.ts';
import { Eq, M, MethodsPage, order, sci, Table } from '../../shared/prose.tsx';
import { EXPERIMENTS, GRID } from '../model/experiments.ts';

const SECTIONS = [['idea', 'The idea'], ['equations', 'The equations'], ['numbers', 'Reynolds and Womersley'], ['solving', 'Solving it'], ['result', 'What it shows'], ['accuracy', 'Accuracy'], ['limits', 'Limitations'], ['sources', 'Sources']] as const;
const span = ([a, b]: number[]) => (b - a < 0.05 ? b.toFixed(1) : `${a.toFixed(1)} to ${b.toFixed(1)}`);

export default function Methods() {
  const worst = (key: 'speedError' | 'dropError' | 'shearError') => percent(Math.max(...results.narrowed.map((n) => n.app[key])));
  return (
    <MethodsPage title="Blood flow: methods and accuracy" sections={SECTIONS}>
      <section id="idea">
        <p>Blood is pushed through a round, stiff artery with a smooth narrowing. The simulation solves the equations of fluid motion everywhere inside it and reads off speed, pressure and the rubbing force on the wall.</p>
      </section>
      <section id="equations"><h2>The equations</h2>
        <p>The Navier–Stokes equations say that blood speeds up or slows down because of pressure and friction, and that none of it is lost on the way:</p>
        <Eq label="Incompressible Navier-Stokes equations" tex={String.raw`\frac{\partial\mathbf u}{\partial t}+(\mathbf u\cdot\nabla)\mathbf u=-\nabla p+\nu\nabla^2\mathbf u,\qquad\nabla\cdot\mathbf u=0`} />
        <p>The flow is taken to be the same all the way round the artery. Two quantities then describe it fully: the stream function <M>{String.raw`\psi`}</M>, whose lines blood follows, and <M>{String.raw`\Omega`}</M>, the local spin divided by the distance <M>r</M> from the middle:</p>
        <Eq label="Transport of Omega and equation for psi" tex={String.raw`\begin{aligned}\frac{\partial\Omega}{\partial t}+u\,\Omega_x+v\,\Omega_r&=\nu\left(\Omega_{xx}+\Omega_{rr}+\tfrac3r\Omega_r\right)\\[4pt]\psi_{xx}+\psi_{rr}-\tfrac1r\psi_r&=-r^2\,\Omega\end{aligned}`} />
        <p>with <M>{String.raw`u=\psi_r/r`}</M> along the artery and <M>{String.raw`v=-\psi_x/r`}</M> across it. These are the same equations, written so that no blood can be lost.</p>
        <p>At the wall blood stands still. Lengths are in radii of the healthy artery and speeds in its average speed.</p>
      </section>
      <section id="numbers"><h2>Reynolds and Womersley</h2>
        <p>The <b>Reynolds number</b> compares how strongly blood keeps going with how strongly it sticks: average speed × width ÷ <M>{String.raw`\nu`}</M>. The <b>Womersley number</b> compares the length of a beat with the time friction needs to act across the artery. When it is large, the middle and the edge of the flow move out of step.</p>
      </section>
      <section id="solving"><h2>Solving it</h2>
        <ul>
          <li>{GRID.nx} × {GRID.nr} cells between the middle and the wall, stretched to follow the narrowing.</li>
          <li>Central differences in space, second-order Adams–Bashforth steps in time. The step is chosen from the settings to stay stable.</li>
          <li>The equation for <M>{String.raw`\psi`}</M> is solved directly at each step. Its matrix is factored once per run.</li>
          <li>Pressure follows from the speed and friction along the middle of the artery.</li>
          <li>Each run starts abruptly, so its first moments show the flow settling in.</li>
        </ul>
        <p>The white particles are moved by the computed speed. They are not decoration.</p>
      </section>
      <section id="result"><h2>What it shows</h2>
        <p>All values are compared with a healthy artery at the same average flow, after the flow has settled. For pulsing flow, the range over one beat is given.</p>
        <Table head={['Experiment', 'Top speed', 'Pressure loss', 'Wall force', 'Backward zone']} rows={results.experiments.map((r) => [EXPERIMENTS.find((e) => e.id === r.experiment)!.name, span(r.topSpeed), span(r.pressureDrop), span(r.wallForce), span(r.reversed)])} />
        <p>Top speed is compared with the average speed, so it is 2 in a healthy artery. The backward zone is in radii. Pressure loss is measured from 2 to 16 radii.</p>
      </section>
      <section id="accuracy"><h2>Accuracy</h2>
        <Table head={['Check, at the grid used here', 'Largest difference']} rows={[
          ['Healthy artery: speed, against the exact parabola', sci(results.pipeApp.speedError)],
          ['Pulsing flow in a straight artery, against the exact Womersley solution', sci(Math.max(...results.womersleyApp.map((r) => r.error)))],
          ['Narrowed artery: speed, against a separate Python solver', worst('speedError')],
          ['Narrowed artery: pressure loss, against the same', worst('dropError')],
          ['Narrowed artery: wall force, against the same', worst('shearError')],
        ]} />
        <p>The narrowed artery is compared at nine places along it. Differences are relative to the largest value. The wall force is the hardest to get right, and the Python solver's own value still moves by up to {percent(Math.max(...results.narrowed.map((n) => n.reference.meshChange.shear / Math.max(...n.reference.shear))))} when its mesh is refined.</p>
        <p>The differences shrink as the grid gets finer (50% narrowing, Reynolds number 200):</p>
        <Table head={['Grid', 'Speed', 'Pressure loss', 'Wall force']} rows={results.narrowed[1].grids.map((g) => [`${g.nx} × ${g.nr}`, percent(g.speedError), percent(g.dropError), percent(g.shearError)])} />
        <p>Pulsing flow, Womersley number 6. Error should fall about fourfold each time, order 2:</p>
        <Table head={['Cells across', 'Largest error', 'Order']} rows={results.womersley[1].map((r) => [r.nr, sci(r.error), order(r.order)])} />
      </section>
      <section id="limits"><h2>Limitations</h2>
        <ul>
          <li>The wall is stiff. Real arteries stretch with each beat.</li>
          <li>The flow is the same all the way round, so it cannot become turbulent or swing to one side. Real flow behind a severe narrowing can do both, which is why the Reynolds number and the narrowing are limited here.</li>
          <li>Blood is treated as a simple fluid like water. Real blood gets thinner when it is sheared faster.</li>
          <li>The same amount of blood is pushed through however narrow the artery is. In a body, the flow would drop.</li>
          <li>The artery is straight, with a smooth, even narrowing and no branches.</li>
          <li>The pulse is a simple sine wave, not a measured heartbeat.</li>
          <li>Values are relative. None can be used to judge a real artery.</li>
        </ul>
      </section>
      <section id="sources"><h2>Sources</h2>
        <p>The exact solution for pulsing flow is from J. R. Womersley (1955), Method for the calculation of velocity, rate of flow and viscous drag in arteries when the pressure gradient is known, <i>Journal of Physiology</i> 127, 553–563. The shape of the narrowing and its settings are choices made for this project.</p>
      </section>
    </MethodsPage>
  );
}
