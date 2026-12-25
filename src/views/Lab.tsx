import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import type { LabController, LabState } from '../state/lab.ts';
import { viewSettings, type Tool } from '../state/viewSettings.ts';
import type { ExperimentConfig, Shape } from '../simulation/types.ts';
import { pulseOnsets } from '../simulation/stimuli.ts';
import { ExperimentPanel } from '../components/ExperimentPanel.tsx';
import { TissueView } from '../components/TissueView.tsx';
import { TraceChart, type ChartMark } from '../components/TraceChart.tsx';
import { Icon, NumberField, ProbeGlyph, Segmented } from '../components/controls.tsx';
import { fixed, percent } from '../components/format.ts';
import { INK, PROBE_COLORS } from '../visualization/theme.ts';
import type { ColorMapName } from '../visualization/colorMaps.ts';
import type { FieldKind, Overlays } from '../visualization/fieldRenderer.ts';

const TOOLS: [Tool, string, string][] = [
  ['inspect', 'Inspect', 'Point at the field to read values. Drag probes and electrodes to move them.'],
  ['stimulate', 'Stimulate', 'Click tissue to add a pulse: radius 2, amplitude 1.2, duration 1.'],
  ['probe', 'Add probe', 'Click tissue to place a probe.'],
  ['obstacle', 'Obstacle', 'Drag to draw a non-conducting disc. This restarts the run.'],
  ['slow', 'Slow region', 'Drag to draw a disc with a quarter of the coupling. This restarts the run.'],
];
const LAYERS: [keyof Overlays, string][] = [
  ['front', 'Excitation contour (u = threshold)'],
  ['recovery', 'Recovery contour (v = 1)'],
  ['isochrones', 'Isochrones on the activation map'],
  ['probes', 'Probes'],
  ['electrodes', 'Lead electrodes'],
  ['stimuli', 'Stimulus footprints'],
  ['tips', 'Phase singularities'],
];
const SPEEDS: [string, string][] = [['1', '1×'], ['4', '4×'], ['8', '8×'], ['16', '16×'], ['max', 'Max']];
const PLAY = 'M4 2.5v11l9-5.5z', PAUSE = 'M4 2.5h3v11H4zM9 2.5h3v11H9z';
const STATUS: Record<LabState['state'], string> = {
  loading: 'Preparing', paused: 'Paused', running: 'Running', finished: 'Finished', error: 'Stopped: numerical error',
};

export function Lab({ ctrl, s }: { ctrl: LabController; s: LabState }) {
  const view = useSyncExternalStore(viewSettings.subscribe, viewSettings.get);
  const config = s.run?.config ?? null;
  const [draft, setDraft] = useState<ExperimentConfig | null>(null);
  useEffect(() => { if (config) setDraft(structuredClone(config)); }, [config]);

  const load = (c: ExperimentConfig) => ctrl.load(c, true);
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

  const running = s.state === 'running';
  const shownT = s.replay ?? s.t;
  const tool = TOOLS.find(([id]) => id === view.tool)!;
  if (!config || !draft) {
    return s.error ? <p className="loading bad" role="alert">{s.error}</p> : <p className="loading">Preparing the solver…</p>;
  }
  const dt = s.run!.policy.dt;

  return (
    <div className="lab">
      <h1 className="sr">Tissue laboratory: {config.name}</h1>
      <ExperimentPanel active={config} draft={draft} setDraft={setDraft} onLoad={load} onApply={apply} />

      <section className="stage" aria-label="Tissue view">
        <div className="toolbar">
          <Segmented label="Displayed field" value={view.surface ? 'surface' : view.field}
            options={[['u', 'Excitation'], ['v', 'Recovery'], ['activation', 'Activation'], ['coupling', 'Coupling'], ['surface', '3D']] as [FieldKind | 'surface', string][]}
            onChange={(f) => viewSettings.set(f === 'surface' ? { surface: true } : { surface: false, field: f })} />
          <details className="menu">
            <summary>Layers</summary>
            <div className="menu-body menu-right checks">
              {LAYERS.map(([k, label]) => (
                <label key={k}><input type="checkbox" checked={view.overlays[k]} onChange={(e) => viewSettings.set({ overlays: { ...view.overlays, [k]: e.target.checked } })} />{label}</label>
              ))}
              <hr />
              <label className="row">Excitation colours
                <select value={view.colorMap} onChange={(e) => viewSettings.set({ colorMap: e.target.value as ColorMapName })}>
                  {['mako', 'viridis', 'cividis', 'magma'].map((m) => <option key={m}>{m}</option>)}
                </select>
              </label>
            </div>
          </details>
        </div>
        <TissueView ctrl={ctrl} s={s} onGeometry={addRegion} />
        {s.replay !== null && <p className="replay-badge">Stored frame, t = {fixed(s.replay, 1)} <button className="quiet" onClick={() => ctrl.leaveReplay()}>Return to latest</button></p>}
        {!view.surface && (
          <div className="tools">
            <Segmented label="Pointer tool" value={view.tool} options={TOOLS.map(([id, l]) => [id, l] as const)} onChange={(t) => viewSettings.set({ tool: t })} />
            <p className="hint">{tool[2]}</p>
          </div>
        )}
        {(s.error || s.notice) && (
          <div className={`banner ${s.error ? 'fatal' : ''}`} role="alert">
            <p>{s.error ?? s.notice}</p>
            {s.error && <button onClick={() => ctrl.reset()}>Reset</button>}
            {s.error && <button onClick={() => ctrl.load({ ...config, time: { ...config.time, maxDt: config.time.maxDt / 2 } })}>Reset with half the timestep</button>}
          </div>
        )}
        <Transport ctrl={ctrl} s={s} running={running} shownT={shownT} dt={dt} />
      </section>

      <Readouts ctrl={ctrl} s={s} shownT={shownT} config={config} />
    </div>
  );
}

/** Probes that would end up on a new obstacle are dropped rather than blocking the edit. */
function keepOnTissue(c: ExperimentConfig, s: LabState) {
  const covered = (x: number, y: number) => c.regions.some((r) => r.kind === 'insulator' &&
    (r.shape.type === 'ellipse' ? ((x - r.shape.cx) / r.shape.rx) ** 2 + ((y - r.shape.cy) / r.shape.ry) ** 2 <= 1.1
      : x >= r.shape.x0 - 0.5 && x <= r.shape.x1 + 0.5 && y >= r.shape.y0 - 0.5 && y <= r.shape.y1 + 0.5));
  return s.probes.filter((p) => !covered(p.x, p.y));
}

function Transport({ ctrl, s, running, shownT, dt }: { ctrl: LabController; s: LabState; running: boolean; shownT: number; dt: number }) {
  const finished = s.state === 'finished';
  const dead = s.state === 'error' || s.state === 'loading';
  return (
    <div className="transport" role="group" aria-label="Run controls">
      <button className="primary play" disabled={dead} onClick={() => ctrl.toggle()}>
        <Icon d={running ? PAUSE : PLAY} />{running ? 'Pause' : finished ? 'Extend' : s.t > 0 ? 'Resume' : 'Run'}
      </button>
      <button disabled={dead || running} onClick={() => ctrl.step(1)} title={`Advance one timestep, dt = ${fixed(dt, 5)}`}>+1 step</button>
      <button disabled={dead || running} onClick={() => ctrl.step(Math.round(1 / dt))} title={`Advance ${Math.round(1 / dt)} timesteps`}>+1.0</button>
      <button onClick={() => ctrl.reset()}>Reset</button>
      <div className="scrub">
        <input type="range" min={0} max={s.tEnd || 1} step="any" value={shownT} aria-label="Model time: drag back to replay stored frames"
          style={{ '--f': `${(100 * shownT) / (s.tEnd || 1)}%`, '--g': `${(100 * s.t) / (s.tEnd || 1)}%` } as React.CSSProperties}
          onChange={(e) => ctrl.scrub(Math.min(s.t, Number(e.target.value)))} />
      </div>
      <output className="clock"><b>{shownT.toFixed(1)}</b> / {s.tEnd.toFixed(0)}</output>
      <label className="speed"><span className="sr">Playback speed, model time per second</span>
        <select value={s.speed === null ? 'max' : String(s.speed)} title="Model time per second of wall-clock time"
          onChange={(e) => ctrl.setSpeed(e.target.value === 'max' ? null : Number(e.target.value))}>
          {SPEEDS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
      </label>
      <p className={`status ${s.state}`} role="status">{STATUS[s.state]}</p>
    </div>
  );
}

function Readouts({ ctrl, s, shownT, config }: { ctrl: LabController; s: LabState; shownT: number; config: ExperimentConfig }) {
  const [idx, setIdx] = useState<number | null>(null);
  const [showV, setShowV] = useState(true);
  const { run, lead } = s;
  const slots = s.probes.map((p) => 'ABCD'.indexOf(p.id)).sort();
  const subscribe = useMemo(() => (f: () => void) => ctrl.onFrame(f), [ctrl]);
  const pulses = useMemo(() => [...config.stimuli, ...s.added].flatMap((q) => pulseOnsets(q, s.tEnd)), [config, s.added, s.tEnd]);
  const stim: ChartMark[] = pulses.map((t) => ({ t, kind: 'stimulus' }));
  const act: ChartMark[] = s.metrics.flatMap((m) => (m.activation === null ? [] : [{ t: m.activation, kind: 'activation' as const, color: PROBE_COLORS['ABCD'.indexOf(m.id)] }]));
  const x: [number, number] = [0, s.tEnd || 1];
  const T = ctrl.traces;
  const at = (k: number) => fixed(idx !== null ? T[k]?.[idx] : T[k]?.at(-1), 3);
  const atT = idx !== null ? T[0]?.[idx] : undefined;
  const common = { subscribe, xRange: x, now: s.replay, onSeek: (t: number) => ctrl.scrub(t), syncKey: 'lab', onCursor: setIdx };
  const probeSeries = slots.map((q) => ({ label: `Probe ${'ABCD'[q]}`, color: PROBE_COLORS[q] }));

  return (
    <aside className="panel right" aria-label="Measurements">
      <dl className="readouts">
        <div><dt>Model time</dt><dd>{fixed(shownT, 1)}</dd></div>
        <div><dt title="Share of tissue cells with u at or above the threshold right now">Excited now</dt><dd>{percent(s.excited)}</dd></div>
        <div><dt title="Share of tissue cells activated at least once">Activated</dt><dd>{percent(s.activated)}</dd></div>
        <div><dt title="x-separation of probes A and B divided by their activation delay. Valid for a front moving along x.">Speed A→B</dt><dd title={s.velocity.reason}>{fixed(s.velocity.value, 3)}</dd></div>
        <div><dt title="Timestep, grid spacing">dt, h</dt><dd>{run!.policy.dt.toPrecision(2)}, {run!.grid.h.toPrecision(3)}</dd></div>
        <div><dt title="Achieved model time per wall-clock second">Time per second</dt><dd>{s.state === 'running' && s.modelRate > 0 ? <>{fixed(s.modelRate, 1)}{s.speed !== null && s.modelRate < 0.85 * s.speed && <small title="The solver is running as fast as this device allows at this resolution"> of {s.speed}</small>}</> : '–'}</dd></div>
      </dl>

      <section className="plot">
        <header>
          <h2>Probes</h2>
          <Segmented label="Probe variables" value={showV ? 'uv' : 'u'} options={[['u', 'u'], ['uv', 'u and v']] as const} onChange={(k) => setShowV(k === 'uv')} />
        </header>
        <table className="probe-table">
          <thead><tr><th>Probe</th><th>u</th><th>v</th><th title="First upward threshold crossing">Activated</th><th title="Model APD90 of the latest complete action potential">APD90</th><th><span className="sr">Remove</span></th></tr></thead>
          <tbody>
            {[...s.probes].sort((a, b) => a.id.localeCompare(b.id)).map((p) => {
              const q = 'ABCD'.indexOf(p.id);
              const m = s.metrics.find((r) => r.id === p.id);
              return (
                <tr key={p.id}>
                  <th scope="row" title={`x ${p.x}, y ${p.y}`}><ProbeGlyph slot={q} /> {p.id}</th>
                  <td>{at(3 + 2 * q)}</td><td>{at(4 + 2 * q)}</td>
                  <td>{fixed(m?.activation)}</td>
                  <td>{m?.last?.apd90 != null ? fixed(m.last.apd90, 1) : m?.last?.status === 'pending' ? 'pending' : '–'}</td>
                  <td><button className="quiet x" aria-label={`Remove probe ${p.id}`} onClick={() => ctrl.setProbes(s.probes.filter((r) => r.id !== p.id))}>×</button></td>
                </tr>
              );
            })}
            {!s.probes.length && <tr><td colSpan={6} className="empty">No probes. Use Add probe below the field.</td></tr>}
          </tbody>
        </table>
        <div className="chart-box u"><TraceChart {...common} ariaLabel="Excitation u at each probe against model time" series={probeSeries}
          getData={() => [ctrl.traces[0], ...slots.map((q) => ctrl.traces[3 + 2 * q])]} yRange={[-0.05, 1.1]} yLabel="u"
          marks={[...stim, ...act]} refs={[{ y: config.analysis.threshold }]} /></div>
        {showV && <div className="chart-box v"><TraceChart {...common} ariaLabel="Recovery v at each probe against model time" series={probeSeries}
          getData={() => [ctrl.traces[0], ...slots.map((q) => ctrl.traces[4 + 2 * q])]} yRange={[-0.1, 2.4]} yLabel="v" /></div>}
      </section>

      <section className="plot">
        <header><h2>Virtual lead signal, arbitrary units</h2><span className="val">{at(1)}</span></header>
        <div className="chart-box lead"><TraceChart {...common} ariaLabel="Virtual lead signal against model time" series={[{ label: 'S = B − A', color: INK, width: 1.75 }]}
          getData={() => [ctrl.traces[0], ctrl.traces[1]]} yRange={null} yLabel="S" xLabel="model time" marks={stim} refs={[{ y: 0 }]} /></div>
        <p className="caption">
          {atT !== undefined ? `Values at t = ${fixed(atT, 1)}. Click to show that frame.` : 'Electrode + minus electrode −, from the simulated sources. Not an ECG.'}
        </p>
        {lead && (
          <details className="advanced">
            <summary>Electrode height</summary>
            <NumberField label="Height above sheet" min={1} max={40} step={1} value={lead.a.z} hint="Model length. Drag − and + on the field to move them; the signal restarts."
              onChange={(z) => ctrl.setLead({ a: { ...lead.a, z }, b: { ...lead.b, z } })} />
          </details>
        )}
      </section>
    </aside>
  );
}
