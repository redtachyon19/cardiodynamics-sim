import { useMemo } from 'react';
import type { ExperimentConfig, Region } from '../model/types.ts';
import { LIMITS, findProblems } from '../model/validate.ts';
import { chooseTimestep } from '../model/integrator.ts';
import { NumberField } from '../../shared/controls.tsx';
import { fixed } from '../../shared/format.ts';

const RESOLUTIONS = [128, 192, 256, 384];

export function sameRun(a: ExperimentConfig, b: ExperimentConfig): boolean {
  const strip = (c: ExperimentConfig) => JSON.stringify({ ...c, probes: 0, lead: 0 });
  return strip(a) === strip(b);
}

function describeRegion(r: Region): string {
  const s = r.shape;
  const at = s.type === 'ellipse' ? `(${s.cx.toFixed(1)}, ${s.cy.toFixed(1)}), radius ${s.rx.toFixed(1)}`
    : `x ${s.x0} to ${s.x1}, y ${s.y0} to ${s.y1}`;
  return `${r.kind === 'insulator' ? 'Insulator' : `D = ${r.D}`} at ${at}`;
}

interface Props {
  active: ExperimentConfig;
  draft: ExperimentConfig;
  setDraft: (c: ExperimentConfig) => void;
}

function editing({ active, draft, setDraft }: Props) {
  const patch = (p: Partial<ExperimentConfig>) => setDraft({ ...draft, ...p });
  return {
    patch,
    s1: draft.stimuli.find((s) => s.id === 'S1'),
    s2: draft.stimuli.find((s) => s.id === 'S2'),
    setStim: (id: string, p: object) => patch({ stimuli: draft.stimuli.map((s) => (s.id === id ? { ...s, ...p } : s)) }),
    was: (f: (c: ExperimentConfig) => unknown) => JSON.stringify(f(active)) !== JSON.stringify(f(draft)),
  };
}

export function ExperimentFields(props: Props) {
  const { draft } = props;
  const { patch, s1, s2, setStim, was } = editing(props);
  return (
    <>
      <NumberField label="Coupling" min={0.1} max={2} step={0.05} value={draft.D} changed={was((c) => c.D)}
        hint="D. Speed grows roughly as its square root." onChange={(D) => patch({ D })} />
      {s1 && <NumberField label="Pulses" min={1} max={12} step={1} value={s1.count ?? 1} changed={was((c) => c.stimuli[0]?.count)}
        onChange={(n) => setStim('S1', { count: Math.round(n), period: s1.period ?? 50 })} />}
      {s1 && (s1.count ?? 1) > 1 && <NumberField label="Pulse interval" min={10} max={100} step={1} value={s1.period ?? 50} changed={was((c) => c.stimuli[0]?.period)}
        hint="Model time from one pulse to the next." onChange={(period) => setStim('S1', { period })} />}
      {s2 && <NumberField label="Second stimulus" min={5} max={100} step={1} value={s2.start} changed={was((c) => c.stimuli.find((s) => s.id === 'S2')?.start)}
        hint="Model time. Reentry needs it to meet the recovering tail." onChange={(start) => setStim('S2', { start })} />}
      {draft.texture && <NumberField label="Texture seed" min={1} max={999} step={1} value={draft.texture.seed} changed={was((c) => c.texture?.seed)}
        hint="The same seed always gives the same geometry." onChange={(x) => patch({ texture: { ...draft.texture!, seed: Math.round(x) } })} />}
    </>
  );
}

export function ApplyBar({ active, draft, setDraft, onApply }: Props & { onApply: (c: ExperimentConfig) => void }) {
  const dirty = !sameRun(active, draft);
  const problems = useMemo(() => (dirty ? findProblems(draft) : []), [dirty, draft]);
  if (!dirty) return null;
  return (
    <div className="banner apply" role="status">
      <p className={problems.length ? 'bad' : ''}>{problems[0] ?? 'Changes start a new run at t = 0.'}</p>
      <button className="primary" disabled={problems.length > 0} onClick={() => onApply(draft)}>Apply and run</button>
      <button onClick={() => setDraft(structuredClone(active))}>Discard</button>
    </div>
  );
}

export function AdvancedSettings(props: Props) {
  const { draft } = props;
  const { patch, s1, setStim, was } = editing(props);
  const h = draft.domain.Lx / draft.grid.nx;
  const Dmax = Math.max(draft.D, ...draft.regions.map((r) => r.D ?? 0));
  const dt = chooseTimestep(draft.time.maxDt, (4 * Dmax) / h ** 2, draft.time.sampleInterval);
  return (
    <>
      {draft.regions.length > 0 && (
        <section>
          <h2>Geometry</h2>
          <ul className="regions">
            {draft.regions.map((r, i) => (
              <li key={r.id + i}>
                <span>{describeRegion(r)}</span>
                <button className="quiet" aria-label={`Remove ${describeRegion(r)}`} onClick={() => patch({ regions: draft.regions.filter((_, k) => k !== i) })}>Remove</button>
              </li>
            ))}
          </ul>
        </section>
      )}
      <details className="fold">
        <summary>Advanced</summary>
        <NumberField label="Threshold parameter a" min={LIMITS.a[0]} max={LIMITS.a[1]} step={0.01} value={draft.model.a} changed={was((c) => c.model.a)}
          hint="Middle root of the cubic reaction term." onChange={(a) => patch({ model: { ...draft.model, a } })} />
        <NumberField label="Recovery factor ε₀" min={LIMITS.epsilon0[0]} max={LIMITS.epsilon0[1]} step={0.002} value={draft.model.epsilon0} changed={was((c) => c.model.epsilon0)}
          hint="Baseline rate of the recovery variable." onChange={(epsilon0) => patch({ model: { ...draft.model, epsilon0 } })} />
        {s1 && <NumberField label="Stimulus amplitude" min={0.2} max={LIMITS.amplitude[1]} step={0.1} value={s1.amplitude} changed={was((c) => c.stimuli[0]?.amplitude)}
          hint="Added to du/dt while a pulse is on." onChange={(amplitude) => setStim('S1', { amplitude })} />}
        <div className={`field ${was((c) => c.grid) ? 'changed' : ''}`}>
          <label htmlFor="grid">Grid</label>
          <select id="grid" value={draft.grid.nx} onChange={(e) => {
            const nx = Number(e.target.value);
            patch({ grid: { nx, ny: Math.round((nx * draft.domain.Ly) / draft.domain.Lx) } });
          }}>
            {[...new Set([...RESOLUTIONS, draft.grid.nx])].sort((a, b) => a - b).map((n) => <option key={n} value={n}>{n} × {Math.round((n * draft.domain.Ly) / draft.domain.Lx)}</option>)}
          </select>
          <p className="hint">Spacing h = {h.toFixed(3)}. Coarser grids run faster and are less accurate.</p>
        </div>
        <NumberField label="Maximum timestep" min={0.001} max={LIMITS.maxDt[1]} step={0.001} value={draft.time.maxDt} changed={was((c) => c.time.maxDt)}
          hint={`These settings run at dt = ${fixed(dt.dt, 5)}${dt.limitedBy === 'diffusion' ? ', lowered by the diffusion limit' : ''}.`}
          onChange={(maxDt) => patch({ time: { ...draft.time, maxDt } })} />
        <p className="hint">Fixed: k = {draft.model.k}, μ₁ = {draft.model.mu1}, μ₂ = {draft.model.mu2}.</p>
      </details>
    </>
  );
}
