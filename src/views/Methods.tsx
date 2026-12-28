import { useMemo, type ReactNode } from 'react';
import katex from 'katex';
import 'katex/dist/katex.min.css';
import validation from '../../examples/results/validation.json';
import cable from '../../examples/results/cable_reference.json';
import presets from '../../examples/results/presets.json';
import benchmark from '../../examples/results/benchmark.json';
import { BASELINE_PARAMS as P } from '../simulation/types.ts';
import { MIN_AMPLITUDE, REST_WINDOW } from '../analysis/activation.ts';
import { PHASE_CENTRE } from '../analysis/phase.ts';
import { DIFFUSION_SAFETY, REACTION_DT_CAP } from '../simulation/integrator.ts';

function Eq({ tex, label }: { tex: string; label: string }) {
  const html = useMemo(() => katex.renderToString(tex, { displayMode: true, throwOnError: true }), [tex]);
  return <div className="eq" role="math" aria-label={label} tabIndex={0} dangerouslySetInnerHTML={{ __html: html }} />;
}
const M = ({ children }: { children: string }) =>
  <span dangerouslySetInnerHTML={{ __html: katex.renderToString(children, { throwOnError: true }) }} />;

function Table({ head, rows, text = 0 }: { head: ReactNode[]; rows: ReactNode[][]; text?: number }) {
  return (
    <div className="table-wrap"><table className="data">
      <thead><tr>{head.map((h, i) => <th key={i} className={i <= text ? 'text' : ''}>{h}</th>)}</tr></thead>
      <tbody>{rows.map((r, i) => <tr key={i}>{r.map((c, j) => (j === 0 ? <th key={j} scope="row">{c}</th> : <td key={j} className={j <= text ? 'text' : ''}>{c}</td>))}</tr>)}</tbody>
    </table></div>
  );
}
const sci = (x: number) => (x === 0 ? '0' : x.toExponential(1).replace('e', ' × 10^').replace(/\^\+?(-?\d+)/, (_, d: string) => [...d].map((c) => (c === '-' ? '⁻' : '⁰¹²³⁴⁵⁶⁷⁸⁹'[+c])).join('')));
const order = (x: number | null) => (x === null ? '–' : x.toFixed(2));
const pct = (x: number) => `${x >= 0 ? '+' : '−'}${Math.abs(100 * x).toFixed(2)}%`;

const SECTIONS = [
  ['question', 'The question'], ['model', 'Model'], ['space', 'Space'], ['time', 'Time'], ['metrics', 'Measurements'],
  ['lead', 'Virtual lead'], ['verification', 'Verification'], ['presets', 'Preset outcomes'], ['limits', 'Limitations'], ['reproduce', 'Reproduce'], ['references', 'References'],
];

export default function Methods() {
  const v = validation;
  const ref = cable.extrapolated;
  const blocked = v.pacing.filter((r) => r.activationsB < r.pulses).map((r) => r.period);
  const passed = v.pacing.filter((r) => r.activationsB === r.pulses).map((r) => r.period);
  const works = v.window.filter((r) => r.reentry).map((r) => r.s2);
  return (
    <div className="methods page">
      <nav className="toc" aria-label="On this page">
        {SECTIONS.map(([id, name]) => <a key={id} href={`#/methods`} onClick={(e) => { e.preventDefault(); document.getElementById(id)?.scrollIntoView(); }}>{name}</a>)}
      </nav>
      <article className="prose">
        <h1>Methods and verification</h1>
        <section id="question">
          <p>Heart muscle is an excitable medium. A cell pushed past a threshold fires, stays excited for a while, and then cannot fire again until it has recovered. Coupled to its neighbours, it passes the excitation on.</p>
          <p>This lab asks how those three ingredients, local excitation, recovery and coupling, produce travelling waves, conduction block and reentry. It solves a published two-variable model on a flat sheet. It is an abstraction of tissue, not a model of a heart or of a patient.</p>
        </section>

        <section id="model"><h2>Model</h2>
          <p>The Aliev–Panfilov equations [1], in the isotropic two-dimensional form and parameter convention of [2]:</p>
          <Eq label="du/dt = div(D grad u) - k u (u-a)(u-1) - u v + I_stim; dv/dt = -(epsilon0 + mu1 v/(u+mu2)) (v + k u (u-a-1))"
            tex={String.raw`\begin{aligned}\frac{\partial u}{\partial t}&=\nabla\!\cdot(D\,\nabla u)-k\,u\,(u-a)(u-1)-u\,v+I_{\mathrm{stim}}\\[4pt]\frac{\partial v}{\partial t}&=-\left(\varepsilon_0+\frac{\mu_1 v}{u+\mu_2}\right)\bigl(v+k\,u\,(u-a-1)\bigr)\end{aligned}`} />
          <p><M>u</M> is normalized excitation and <M>v</M> a dimensionless recovery variable, which does not diffuse. No flux crosses the sheet's edge or the edge of an obstacle: <M>{String.raw`\mathbf n\cdot(D\nabla u)=0`}</M>. Runs start at rest, <M>u=v=0</M>.</p>
          <Table text={2} head={['Parameter', 'Default', 'Meaning']} rows={[
            [<M key="k">k</M>, P.k, 'Strength of the local reaction'], [<M key="a">a</M>, P.a, 'Middle root of the cubic term'],
            [<M key="e">{String.raw`\varepsilon_0`}</M>, P.epsilon0, 'Baseline recovery factor'], [<M key="m">{String.raw`\mu_1`}</M>, P.mu1, 'State-dependent recovery coefficient'],
            [<M key="n">{String.raw`\mu_2`}</M>, P.mu2, 'Recovery denominator offset'], [<M key="d">D</M>, 1, 'Coupling, model length² per model time'],
          ]} />
          <p>Lengths, times and signals stay in model units throughout. The lab defines no conversion to millimetres, milliseconds or millivolts.</p>
        </section>

        <section id="space"><h2>Space</h2>
          <p>The sheet is a uniform grid of square cells. Diffusion is a sum of fluxes through cell faces:</p>
          <Eq label="L(u)_i = 1/h² sum over neighbours of faceD (u_j - u_i), faceD the harmonic mean, zero next to insulators"
            tex={String.raw`L_D(u)_i=\frac1{h^2}\sum_{j\sim i}D_{ij}\,(u_j-u_i),\qquad D_{ij}=\frac{2D_iD_j}{D_i+D_j}`} />
          <p>Each face has one coefficient, so whatever leaves one cell enters its neighbour. Faces at the sheet's edge or next to a non-conducting cell have <M>{'D_{ij}=0'}</M>. Obstacles therefore reflect; they do not absorb. Curved obstacles are resolved as whole cells.</p>
        </section>

        <section id="time"><h2>Time</h2>
          <p>Forward Euler with two buffers: every cell is updated from the same previous time level. The timestep is the smallest of the requested maximum, {REACTION_DT_CAP} for the reaction, and a diffusion bound with a margin of {DIFFUSION_SAFETY}:</p>
          <Eq label="dt at most 0.8 divided by the largest row sum of face couplings over h squared" tex={String.raw`\Delta t\le \frac{0.8}{\max_i\sum_{j}D_{ij}/h^2}\;=\;0.8\,\frac{h^2}{4D}\ \text{ for uniform tissue}`} />
          <p>It is then rounded down so that samples every 0.1 fall on whole steps. Playback speed changes how many steps are computed per second, never their size. Stimulus strength is averaged over each step, so the delivered area does not depend on <M>{String.raw`\Delta t`}</M>.</p>
          <p>State variables are never clamped. If they leave the permitted range the run stops and says where. The equations themselves can run away: if <M>u</M> is held above <M>1+a</M> for long enough, <M>v</M> falls below <M>{String.raw`-\varepsilon_0(u+\mu_2)/\mu_1`}</M> and diverges, also in an adaptive reference solver. The accepted stimulus and parameter ranges avoid this.</p>
        </section>

        <section id="metrics"><h2>Measurements</h2>
          <ul>
            <li><b>Activation time.</b> First upward crossing of <M>u=0.5</M>, interpolated linearly within the step. Cells that never activate have no time.</li>
            <li><b>Speed A→B.</b> Separation in x of the two sampled cells divided by their activation delay. It is only meaningful for a front travelling along x through uniform tissue between aligned probes, and is left blank otherwise.</li>
            <li><b>Model APD90.</b> Time from the upward to the downward crossing of <M>{String.raw`u_{90}=u_{rest}+0.1\,(u_{peak}-u_{rest})`}</M>. The baseline is the minimum in the {REST_WINDOW} time units before activation; events smaller than {MIN_AMPLITUDE} are ignored. Unfinished events read "pending".</li>
            <li><b>Excited now.</b> Fraction of tissue cells with <M>{String.raw`u\ge0.5`}</M>.</li>
            <li><b>Phase singularities.</b> Points around which the phase <M>{String.raw`\operatorname{atan2}\bigl((v-${PHASE_CENTRE.v})/${PHASE_CENTRE.vScale},\,u-${PHASE_CENTRE.u}\bigr)`}</M> winds once, found from wrapped differences around 2 × 2 cells. They also appear briefly where fronts meet refractory tails, so one marker is not proof of reentry.</li>
          </ul>
          <p>These thresholds are numerical definitions, not clinical ones.</p>
        </section>

        <section id="lead"><h2>Virtual lead</h2>
          <p>Two point electrodes sit at height <M>z</M> above the sheet. The signal weights the model's own diffusion source by inverse distance:</p>
          <Eq label="S(t) = integral of (1/r_B - 1/r_A) div(D grad u) dA" tex={String.raw`S(t)=\int_\Omega\left(\frac1{r_B}-\frac1{r_A}\right)\nabla\!\cdot(D\nabla u)\,dA\;\approx\;h^2\sum_i w_i\,L_D(u)_i`} />
          <p>The polarity, B minus A, is a convention. The sum uses the same operator and the same state as the solver. Conductivities, the torso and the return path are left out, so this is a simplified pseudo-electrogram in arbitrary units. It is not an ECG and does not look like one: there are no atria, ventricles or conduction system to produce P, QRS and T waves. Lead-field methods [3] treat the problem properly.</p>
        </section>

        <section id="verification"><h2>Verification</h2>
          <p>These numbers were measured by <code>npm run validate</code> and <code>scripts/verify_convergence.py</code>. Verification means the stated equations are solved correctly. It says nothing about biological accuracy.</p>
          <Table head={['Check', 'Result']} rows={[
            [`Rest state, largest drift after ${v.basics.restSteps.toLocaleString('en')} steps`, sci(v.basics.restMaxDrift)],
            [`Diffusion with obstacle and slow block, relative change of total u after ${v.basics.conservationSteps.toLocaleString('en')} steps`, sci(v.basics.conservationRelativeError)],
            ['Virtual lead, cell sum minus face sum', sci(v.basics.leadEdgeFormDifference)],
          ]} />
          <p><b>Diffusion</b> against the exact solution of the heat equation with no-flux edges. Expected order in h: 2.</p>
          <Table head={['h', 'L2 error', 'Maximum error', 'Order']} rows={v.heat.map((r) => [r.h.toFixed(4), sci(r.l2), sci(r.max), order(r.order)])} />
          <p><b>Single cell, two pulses</b>, against SciPy DOP853 at relative tolerance 10⁻⁹. Expected order in dt: 1.</p>
          <Table head={['dt', 'Largest error in u', 'Largest error in v', 'Order']} rows={v.cell.map((r) => [r.dt, r.u.toFixed(5), r.v.toFixed(5), order(r.order)])} />
          <p><b>Small tissue with an obstacle and a slow block</b>, against an independent sparse-matrix solver in Python.</p>
          <Table head={['dt', 'Largest error in u', 'RMS error in u', 'Order']} rows={v.tissue.map((r) => [r.dt, r.u.toFixed(5), r.rmsU.toFixed(5), order(r.order)])} />
          <p><b>Planar wave</b> at the resolutions the presets use, against a one-dimensional reference extrapolated to h → 0: speed {ref.cv.toFixed(4)}, APD90 {ref.apd90.toFixed(3)}.</p>
          <Table head={['h', 'dt', 'Speed', 'Error', 'APD90', 'Error']} rows={v.planarPresets.map((r) => [r.h.toFixed(3), r.dt.toPrecision(2), r.cv.toFixed(4), pct(r.cv / ref.cv - 1), r.apd90.toFixed(3), pct(r.apd90 / ref.apd90 - 1)])} />
          <p><b>Spiral period</b> at probe A between t = 100 and 200 on three grids: {[v.spiral192, v.spiral256, v.spiral384].map((r) => `${r.meanPeriod.toFixed(2)} (h = ${r.h.toFixed(1)})`).join(', ')}.</p>
          <p><b>Solver speed</b>, one thread, {benchmark.cpu}, Node {benchmark.node}, no rendering:</p>
          <Table head={['Grid', 'Steps per second', 'Model time per second']} rows={benchmark.rows.map((r) => [`${r.n} × ${r.n}`, Math.round(r.stepsPerSecond).toLocaleString('en'), r.modelTimePerSecond.toFixed(1)])} />
        </section>

        <section id="presets"><h2>Preset outcomes</h2>
          <p>Every preset was run headlessly for its whole observation window. Picker thumbnails are frames from those runs.</p>
          <Table text={1} head={['Preset', 'Observed']} rows={presets.presets.map((p) => [<>{p.name}<small>{p.verified ? 'verified' : 'not verified'}</small></>, p.observed])} />
          <p><b>Pacing.</b> With eight pulses, every pulse propagated at intervals of {Math.min(...passed)} and above. At {blocked.join(', ')} the second pulse was blocked.</p>
          <p><b>Reentry window.</b> On a 192 × 192 grid, a second stimulus at t = {works.join(', ')} led to reentry; at {v.window.filter((r) => !r.reentry).map((r) => r.s2).join(', ')} all activity died out.</p>
        </section>

        <section id="limits"><h2>Limitations</h2>
          <ul>
            <li>Two variables stand in for dozens of ion channels, pumps and calcium handling. The model was developed from canine data and reproduces qualitative behaviour.</li>
            <li>The sheet is flat, isotropic and two-dimensional. Real muscle is thick, layered and conducts faster along its fibres.</li>
            <li>There is no contraction, blood flow, pacemaker, conduction system or torso.</li>
            <li>Low coupling is a mathematical slowdown, not a model of fibrosis or ischaemia.</li>
            <li>Forward Euler is first order in time, which is the main error at the default settings.</li>
            <li>Reentry here follows from one geometry and one stimulus pattern. It says nothing about arrhythmia risk.</li>
          </ul>
          <p>A clinically realistic model would need a human ionic model, measured conductivities and fibre directions, patient anatomy, a bidomain or lead-field calculation for signals, and validation against recordings.</p>
        </section>

        <section id="reproduce"><h2>Reproduce</h2>
          <p>Export a recipe from the Tissue view to get everything that defines a run, including stimuli you added by hand. Opening it repeats the run from t = 0; it is not a checkpoint of the state. Runs are deterministic, and random textures come from a stored seed.</p>
          <p>In the repository, <code>npm test</code> runs the numerical tests, <code>npm run reference</code> rebuilds the Python references, <code>npm run validate</code> regenerates the tables above and <code>npm run presets:verify</code> checks the presets.</p>
        </section>

        <section id="references"><h2>References</h2>
          <ol>
            <li>R. R. Aliev and A. V. Panfilov (1996). A simple two-variable model of cardiac excitation. <i>Chaos, Solitons &amp; Fractals</i> 7(3), 293–301. <a href="https://doi.org/10.1016/0960-0779(95)00089-5">doi:10.1016/0960-0779(95)00089-5</a></li>
            <li>Multiparametric analysis of geometric features of fibrotic textures leading to cardiac arrhythmias (2021). <a href="https://pmc.ncbi.nlm.nih.gov/articles/PMC8548304/">PMC8548304</a>. Source of the parameter convention; none of the results here come from that paper.</li>
            <li>openCARP documentation: <a href="https://opencarp.org/documentation/examples/02_ep_tissue/09_leadfield">Lead field ECG</a>.</li>
            <li>openCARP: <a href="https://opencarp.org/getting-started">Getting started</a>, for realistic cell, tissue and organ modelling.</li>
          </ol>
        </section>
      </article>
    </div>
  );
}
