import { useEffect, useMemo, useState, useSyncExternalStore, type CSSProperties } from 'react';
import type { LabController, LabState } from '../state/lab.ts';
import { viewSettings, type Tool } from '../state/viewSettings.ts';
import type { ExperimentConfig, Shape } from '../model/types.ts';
import { PRESETS } from '../model/presets/index.ts';
import { pulseOnsets } from '../model/stimuli.ts';
import { ApplyBar, ExperimentFields, Geometry, ModelSettings } from '../components/ExperimentPanel.tsx';
import { ExportMenu } from '../components/ExportMenu.tsx';
import { TissueView } from '../components/TissueView.tsx';
import { TraceChart, type ChartMark } from '../../shared/TraceChart.tsx';
import { Cells, ExperimentPicker, SpeedPick, Workspace } from '../../shared/Workspace.tsx';
import { Choice, NumberField, Readouts } from '../../shared/controls.tsx';
import { wantsMotion } from '../../shared/simClient.ts';
import { fixed, percent } from '../../shared/format.ts';
import { HOT, INK, PROBE_COLORS } from '../../shared/theme.ts';
import type { FieldKind, Overlays } from '../rendering/fieldRenderer.ts';

const TOOLS: [Tool, string, string][] = [
  ['inspect', 'Inspect', 'Point at the sheet to read values. Drag probes to move them.'],
  ['stimulate', 'Stimulate', 'Click the sheet to start a new wave.'],
  ['probe', 'Add probe', 'Click the sheet to place a probe.'],
  ['obstacle', 'Obstacle', 'Drag to draw a disc that does not conduct. Restarts the run.'],
  ['slow', 'Slow region', 'Drag to draw a disc with a quarter of the coupling. Restarts the run.'],
];
const LAYERS: [keyof Overlays, string][] = [
  ['front', 'Edge of the wave'],
  ['earlier', 'Earlier positions of the wave'],
  ['tips', 'Spiral tip and its path'],
  ['recovery', 'Recovery contour (v = 1)'],
  ['isochrones', 'Isochrones on the activation map'],
  ['probes', 'Probes'],
  ['electrodes', 'Lead electrodes'],
  ['stimuli', 'Stimulus footprints'],
];
const FIELDS: [FieldKind, string][] = [['u', 'Excitation'], ['v', 'Recovery'], ['activation', 'Activation'], ['coupling', 'Coupling']];
const STATUS: Record<LabState['state'], string> = {
  loading: 'Preparing', paused: 'Paused', running: 'Running', finished: 'Finished', error: 'Stopped: numerical error',
};

export function Tissue({ ctrl, s }: { ctrl: LabController; s: LabState }) {
  const view = useSyncExternalStore(viewSettings.subscribe, viewSettings.get);
  const config = s.run?.config ?? null;
  const [draft, setDraft] = useState<ExperimentConfig | null>(null);
  useEffect(() => { if (config) setDraft(structuredClone(config)); }, [config]);

  const apply = (c: ExperimentConfig) => ctrl.load({ ...c, probes: keepOnTissue(c, s), lead: s.lead ?? c.lead }, true);
  const addRegion = (kind: 'insulator' | 'coupling', shape: Shape) => {
    if (!draft) return;
    const D = kind === 'coupling' ? +(draft.D / 4).toFixed(3) : undefined;
    apply({ ...draft, regions: [...draft.regions, { id: `r${draft.regions.length + 1}`, kind, shape, ...(D ? { D } : {}) }] });
  };

  useEffect(() => {
    const f = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (e.ctrlKey || e.metaKey || e.altKey || el.closest('input,select,button,summary,a,textarea')) return;
      if (e.key === ' ') { e.preventDefault(); ctrl.toggle(); }
      else if (e.key === '.') ctrl.step(1);
      else if (e.key === 'r') ctrl.reset();
    };
    addEventListener('keydown', f);
    return () => removeEventListener('keydown', f);
  }, [ctrl]);

  useEffect(() => {
    if (!s.notice) return;
    const t = setTimeout(() => ctrl.notice(null), 6000);
    return () => clearTimeout(t);
  }, [s.notice, ctrl]);

  if (!config || !draft) {
    return s.error ? <p className="loading bad" role="alert">{s.error}</p> : <p className="loading">Preparing the solver…</p>;
  }
  const running = s.state === 'running', dead = s.state === 'error' || s.state === 'loading';
  const shownT = s.replay ?? s.t, end = s.tEnd || 1;
  const preset = PRESETS.some((p) => p.id === config.id);
  const editing = { active: config, draft, setDraft };

  return (
    <Workspace title={`Tissue laboratory: ${config.name}`}
      transport={{
        action: running ? 'Pause' : s.state === 'finished' ? 'Extend' : s.t > 0 ? 'Resume' : 'Run',
        status: STATUS[s.state], disabled: dead, time: shownT, end: s.tEnd, toggle: () => ctrl.toggle(), reset: () => ctrl.reset(),
      }}
      timeline={
        <div className="scrub">
          <input type="range" min={0} max={end} step="any" value={shownT} aria-label="Model time: drag back to replay stored frames"
            style={{ '--f': `${(100 * shownT) / end}%`, '--g': `${(100 * s.t) / end}%` } as CSSProperties}
            onChange={(e) => ctrl.scrub(Math.min(s.t, Number(e.target.value)))} />
        </div>
      }
      alert={<>
        {s.replay !== null && <p className="banner replay-badge"><span>Stored frame, t = {fixed(s.replay, 1)}</span><button onClick={() => ctrl.leaveReplay()}>Return to latest</button></p>}
        {(s.error || s.notice) && (
          <div className={`banner ${s.error ? 'fatal' : ''}`} role="alert">
            <p>{s.error ?? s.notice}</p>
            {s.error && <button onClick={() => ctrl.reset()}>Reset</button>}
            {s.error && <button onClick={() => ctrl.load({ ...config, time: { ...config.time, maxDt: config.time.maxDt / 2 } })}>Reset with half the timestep</button>}
          </div>
        )}
        <ApplyBar {...editing} onApply={apply} />
      </>}
      experiment={<ExperimentPicker value={config.id} summary={config.summary}
        options={[...(preset ? [] : [[config.id, config.name, config.summary] as const]), ...PRESETS.map((p) => [p.id, p.name, p.summary] as const)]}
        onChange={(id) => { const p = PRESETS.find((q) => q.id === id); if (p) ctrl.load(structuredClone(p), true); }} />}
      fields={<ExperimentFields {...editing} />}
      explore={<Explore ctrl={ctrl} s={s} running={running} dead={dead} editing={editing} />}>
      <div className="figure">
        <div className="viewbar">
          <div className="switch"><Choice label="View" value={view.surface ? '3d' : 'flat'} options={[['flat', 'Flat'], ['3d', '3D']] as const}
            onChange={(v) => viewSettings.set(v === '3d' ? { surface: true, field: 'u' } : { surface: false })} /></div>
          {view.tool !== 'inspect' && !view.surface ? (
            <p className="using">{TOOLS.find(([id]) => id === view.tool)![2]}<button onClick={() => viewSettings.set({ tool: 'inspect' })}>Done</button></p>
          ) : !view.surface && view.field === 'u' && (
            <ul className="names">
              <li><i style={{ background: HOT }} />excited</li>
              <li><i style={{ background: '#235062' }} />recovering</li>
              <li><i className="dash" />earlier wave</li>
              {ctrl.tipPath.length > 0 && <li><i style={{ background: '#C4E6F3', height: 2 }} />path of the tip</li>}
            </ul>
          )}
        </div>
        <TissueView ctrl={ctrl} s={s} onGeometry={addRegion} />
      </div>
      <Signals ctrl={ctrl} s={s} config={config} />
    </Workspace>
  );
}

function keepOnTissue(c: ExperimentConfig, s: LabState) {
  const covered = (x: number, y: number) => c.regions.some((r) => r.kind === 'insulator' &&
    (r.shape.type === 'ellipse' ? ((x - r.shape.cx) / r.shape.rx) ** 2 + ((y - r.shape.cy) / r.shape.ry) ** 2 <= 1.1
      : x >= r.shape.x0 - 0.5 && x <= r.shape.x1 + 0.5 && y >= r.shape.y0 - 0.5 && y <= r.shape.y1 + 0.5));
  return s.probes.filter((p) => !covered(p.x, p.y));
}

const slotsOf = (s: LabState) => s.probes.map((p) => 'ABCD'.indexOf(p.id)).sort();

function useChart(ctrl: LabController, s: LabState, config: ExperimentConfig) {
  const subscribe = useMemo(() => (f: () => void) => ctrl.onFrame(f), [ctrl]);
  const pulses = useMemo(() => [...config.stimuli, ...s.added].flatMap((q) => pulseOnsets(q, s.tEnd)), [config, s.added, s.tEnd]);
  const marks: ChartMark[] = pulses.map((t) => ({ t, kind: 'stimulus' }));
  return { marks, common: { subscribe, xRange: [0, s.tEnd || 1] as [number, number], now: s.replay, onSeek: (t: number) => ctrl.scrub(t), syncKey: 'lab' } };
}

function Signals({ ctrl, s, config }: { ctrl: LabController; s: LabState; config: ExperimentConfig }) {
  const [idx, setIdx] = useState<number | null>(null);
  const { marks, common } = useChart(ctrl, s, config);
  const slots = slotsOf(s), T = ctrl.traces;
  const at = (k: number) => fixed(idx !== null ? T[k]?.[idx] : T[k]?.at(-1), 2);
  return (
    <div className="charts" aria-label="Signals">
      {slots.map((q) => (
        <section className="plot" key={q}>
          <header><h2>Signal at {'ABCD'[q]}</h2><span className="val">{at(3 + 2 * q)}</span></header>
          <div className="chart-box"><TraceChart {...common} onCursor={setIdx} ariaLabel={`Excitation at probe ${'ABCD'[q]} against model time`} series={[{ label: 'u', color: HOT }]}
            getData={() => [ctrl.traces[0], ctrl.traces[3 + 2 * q]]} yRange={[-0.05, 1.15]} marks={marks} /></div>
        </section>
      ))}
      <section className="plot">
        <header><h2>Virtual lead</h2><p className="hint">difference between two points above the sheet, not an ECG</p><span className="val">{at(1)}</span></header>
        <div className="chart-box"><TraceChart {...common} onCursor={setIdx} ariaLabel="Virtual lead signal against model time" series={[{ label: 'S = B − A', color: INK, width: 1.75 }]}
          getData={() => [ctrl.traces[0], ctrl.traces[1]]} yRange={null} xLabel="model time" marks={marks} /></div>
      </section>
    </div>
  );
}

type Editing = { active: ExperimentConfig; draft: ExperimentConfig; setDraft: (c: ExperimentConfig) => void };

function Explore({ ctrl, s, running, dead, editing }: { ctrl: LabController; s: LabState; running: boolean; dead: boolean; editing: Editing }) {
  const view = useSyncExternalStore(viewSettings.subscribe, viewSettings.get);
  const { marks, common } = useChart(ctrl, s, editing.active);
  const { run, lead } = s;
  const { dt } = run!.policy;
  const slots = slotsOf(s), T = ctrl.traces;
  const pick = (tool: Tool) => {
    viewSettings.set({ tool, surface: false });
    if (tool !== 'inspect') scrollTo({ top: 0, behavior: wantsMotion() ? 'smooth' : 'auto' });
  };
  return (
    <>
      <Cells title="Explore further">
        <section>
          <Choice label="Draw on the sheet" value={view.tool} options={TOOLS.map(([id, l]) => [id, l] as const)} onChange={pick} />
          <Geometry {...editing} />
        </section>
        <Choice label="Colour shows" value={view.field} options={FIELDS} onChange={(field) => viewSettings.set({ surface: false, field })} />
        <section><h3>Numbers</h3><Readouts items={[
          ['Excited now', percent(s.excited), 'Share of tissue cells with u at or above the threshold right now'],
          ['Activated', percent(s.activated), 'Share of tissue cells activated at least once'],
          ['Between beats', fixed(s.metrics.find((m) => m.id === 'A')?.interval, 1), 'Model time between the last two waves at probe A. For a spiral, this is one turn.'],
          ['Speed A→B', fixed(s.velocity.value, 3), s.velocity.reason ?? 'x-separation of probes A and B divided by their activation delay. Valid for a front moving along x.'],
        ]} /></section>
        <section>
          <h3>Playback</h3>
          <SpeedPick value={s.speed} speeds={[1, 4, 8, 16]} onChange={(v) => ctrl.setSpeed(v)} />
          <button disabled={dead || running} onClick={() => ctrl.step(1)} title={`Pause first. Advances one timestep, dt = ${fixed(dt, 5)}`}>One step</button>
          <button disabled={dead || running} onClick={() => ctrl.step(Math.round(1 / dt))} title={`Pause first. Advances ${Math.round(1 / dt)} timesteps`}>Forward 1.0</button>
        </section>
        <ExportMenu ctrl={ctrl} s={s} />
      </Cells>
      <Cells title="Fine tuning">
        <fieldset className="choice checks">
          <legend>Layers</legend>
          {LAYERS.map(([k, label]) => (
            <label key={k}><input type="checkbox" checked={view.overlays[k]} onChange={(e) => viewSettings.set({ overlays: { ...view.overlays, [k]: e.target.checked } })} />{label}</label>
          ))}
        </fieldset>
        <section className="plot wide">
          <h3>Probes</h3>
          <table className="probe-table">
            <thead><tr><th>Probe</th><th>u</th><th>v</th><th title="First upward threshold crossing">Activated</th><th title="Model APD90 of the latest complete action potential">APD90</th><th><span className="sr">Remove</span></th></tr></thead>
            <tbody>
              {slots.map((q) => {
                const p = s.probes.find((r) => r.id === 'ABCD'[q])!;
                const m = s.metrics.find((r) => r.id === p.id);
                return (
                  <tr key={p.id}>
                    <th scope="row" title={`x ${p.x}, y ${p.y}`}><i className="swatch" style={{ background: PROBE_COLORS[q] }} />{p.id}</th>
                    <td>{fixed(T[3 + 2 * q]?.at(-1), 3)}</td><td>{fixed(T[4 + 2 * q]?.at(-1), 3)}</td>
                    <td>{fixed(m?.activation)}</td>
                    <td>{m?.last?.apd90 != null ? fixed(m.last.apd90, 1) : m?.last?.status === 'pending' ? 'pending' : '–'}</td>
                    <td><button className="quiet" aria-label={`Remove probe ${p.id}`} onClick={() => ctrl.setProbes(s.probes.filter((r) => r.id !== p.id))}>×</button></td>
                  </tr>
                );
              })}
              {!s.probes.length && <tr><td colSpan={6} className="empty">No probes. Use Add probe above.</td></tr>}
            </tbody>
          </table>
          <p className="hint">Recovery v at each probe</p>
          <div className="chart-box"><TraceChart {...common} ariaLabel="Recovery v at each probe against model time" series={slots.map((q) => ({ label: `Probe ${'ABCD'[q]}`, color: PROBE_COLORS[q] }))}
            getData={() => [ctrl.traces[0], ...slots.map((q) => ctrl.traces[4 + 2 * q])]} yRange={[-0.1, 2.4]} marks={marks} /></div>
          </section>
        <section className="wide">
          <h3>Model</h3>
          <div className="settings">
            <ModelSettings {...editing} />
            {lead && <NumberField label="Electrode height" min={1} max={40} step={1} value={lead.a.z} hint="For the virtual lead. Turn on the Lead electrodes layer to drag − and +."
              onChange={(z) => ctrl.setLead({ a: { ...lead.a, z }, b: { ...lead.b, z } })} />}
          </div>
          <Readouts items={[
            ['Timestep, spacing', `${dt.toPrecision(2)}, ${run!.grid.h.toPrecision(3)}`, 'dt and h of this run'],
            ['Time per second', running && s.modelRate > 0 ? <>{fixed(s.modelRate, 1)}{s.speed !== null && s.modelRate < 0.85 * s.speed && <small title="The solver is running as fast as this device allows at this resolution"> of {s.speed}</small>}</> : '–', 'Achieved model time per second'],
          ]} />
        </section>
      </Cells>
    </>
  );
}
