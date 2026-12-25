import { useEffect, useMemo, useRef, useState } from 'react';
import type { CompareReply, CompareSide } from '../simulation/compareWorker.ts';
import type { ExperimentConfig } from '../simulation/types.ts';
import { presetById } from '../simulation/presets/index.ts';
import { makeGrid } from '../simulation/grid.ts';
import { findProblems } from '../simulation/validate.ts';
import { detectActionPotentials } from '../analysis/activation.ts';
import { drawField, FieldImage, scaleFor, type FieldKind } from '../visualization/fieldRenderer.ts';
import { Segmented } from '../components/controls.tsx';
import { TraceChart } from '../components/TraceChart.tsx';
import { fixed } from '../components/format.ts';
import { PROBE_COLORS } from '../visualization/theme.ts';

/** B differs from the reference sheet A by exactly one thing. */
const CASES: { id: string; name: string; edit: (c: ExperimentConfig) => ExperimentConfig }[] = [
  { id: 'obstacle', name: 'Insulating disc', edit: (c) => ({ ...c, regions: presetById('obstacle').regions }) },
  { id: 'slow', name: 'Low-coupling block, D = 0.2', edit: (c) => ({ ...c, regions: presetById('slow-region').regions }) },
  { id: 'texture', name: 'Seeded obstacle texture', edit: (c) => ({ ...c, texture: presetById('texture').texture }) },
  { id: 'halfD', name: 'Coupling D = 0.5 everywhere', edit: (c) => ({ ...c, D: 0.5 }) },
  { id: 'a', name: 'Threshold parameter a = 0.15', edit: (c) => ({ ...c, model: { ...c.model, a: 0.15 } }) },
  { id: 'eps', name: 'Recovery factor ε₀ = 0.03', edit: (c) => ({ ...c, model: { ...c.model, epsilon0: 0.03 } }) },
];
const T_END = 80;
const COLORS = [PROBE_COLORS[0], PROBE_COLORS[1]] as const;

const reference = (): ExperimentConfig => ({
  ...presetById('planar'), id: 'reference', name: 'Uniform tissue', grid: { nx: 128, ny: 128 },
  probes: [{ id: 'A', x: 8, y: 25.8 }, { id: 'B', x: 44, y: 25.8 }],
});

type Frame = Extract<CompareReply, { type: 'FRAME' }>;

export default function Analysis({ current }: { current: ExperimentConfig | null }) {
  const [id, setId] = useState('obstacle');
  const [field, setField] = useState<FieldKind>('activation');
  // Every reported frame is kept (about 130 kB each) so that the pair can be scrubbed.
  const [frames, setFrames] = useState<Frame[]>([]);
  const [pick, setPick] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const worker = useRef<Worker | null>(null);
  const runId = useRef(0);

  const currentUsable = current && current.domain.Lx === 51.2 && current.domain.Ly === 51.2 && current.regions.length + (current.texture ? 1 : 0) > 0;
  const [a, b, name] = useMemo(() => {
    const ref = reference();
    if (id === 'current' && current) {
      const mine = { ...ref, model: current.model, D: current.D, regions: current.regions, texture: current.texture, stimuli: current.stimuli };
      return [{ ...ref, stimuli: current.stimuli }, mine, current.name] as const;
    }
    const c = CASES.find((q) => q.id === id)!;
    return [ref, c.edit(ref), c.name] as const;
  }, [id, current]);

  useEffect(() => {
    const w = new Worker(new URL('../simulation/compareWorker.ts', import.meta.url), { type: 'module' });
    w.onmessage = ({ data }: MessageEvent<CompareReply>) => {
      if (data.runId !== runId.current) return;
      if (data.type === 'ERROR') setError(data.message); else setFrames((f) => [...f, data]);
    };
    worker.current = w;
    return () => w.terminate();
  }, []);
  const start = () => {
    const problems = [...findProblems(a), ...findProblems(b)];
    setFrames([]);
    setPick(null);
    setError(problems[0] ?? null);
    if (!problems.length) worker.current?.postMessage({ runId: ++runId.current, a, b, tEnd: T_END });
  };
  useEffect(start, [a, b]);

  const apd = (s: CompareSide, k: number) => detectActionPotentials(s.columns[0], s.columns[k], 0.5)[0]?.apd90 ?? null;
  const rows: [string, string, (s: CompareSide) => number | null, number][] = [
    ['Activation at probe A', 'model time', (s) => s.activation[0], 2],
    ['Activation at probe B', 'model time', (s) => s.activation[1], 2],
    ['Delay A to B', 'model time', (s) => (s.activation[0] !== null && s.activation[1] !== null ? s.activation[1] - s.activation[0] : null), 2],
    ['Model APD90 at B', 'model time', (s) => apd(s, 5), 2],
    ['Tissue activated', '% of tissue cells', (s) => 100 * s.activated, 1],
  ];
  const last = frames.at(-1) ?? null;
  const frame = pick === null || !last ? last : frames.reduce((p, q) => (Math.abs(q.t - pick) < Math.abs(p.t - pick) ? q : p));
  const firstMax = last ? Math.max(10, ...last.sides.map((s) => s.first.reduce((m, x) => (x > m ? x : m), 0))) : 10;
  const names = ['Uniform tissue', name];

  return (
    <div className="page compare">
      <header className="compare-head">
        <div>
          <h1>Compare</h1>
          <p className="lede">Two runs with the same stimulus, grid and probes, advanced to the same model time. Only the listed property differs.</p>
        </div>
        <label className="pick">Compare uniform tissue with
          <select value={id} onChange={(e) => setId(e.target.value)}>
            {CASES.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            {currentUsable && <option value="current">Geometry from the Tissue view: {current.name}</option>}
          </select>
        </label>
        <Segmented label="Field" value={field} options={[['u', 'Excitation'], ['activation', 'Activation'], ['coupling', 'Coupling']] as [FieldKind, string][]} onChange={setField} />
        <button onClick={start}>Run again</button>
        <div className="scrub"><input type="range" min={0} max={T_END} step="any" value={frame?.t ?? 0} aria-label="Model time of both fields"
          style={{ '--f': `${(100 * (frame?.t ?? 0)) / T_END}%`, '--g': `${(100 * (last?.t ?? 0)) / T_END}%` } as React.CSSProperties}
          onChange={(e) => setPick(Number(e.target.value))} /></div>
        <output className="clock">t = <b>{fixed(frame?.t ?? 0, 1)}</b> / {T_END}</output>
      </header>
      {error && <p className="banner fatal" role="alert">{error}</p>}
      <div className="pair">
        {[a, b].map((c, i) => (
          <figure key={i}>
            <figcaption><i className="swatch" style={{ background: COLORS[i] }} />{names[i]}</figcaption>
            <SideField config={c} side={frame?.sides[i] ?? null} t={frame?.t ?? 0} tMax={firstMax} field={field} />
          </figure>
        ))}
      </div>
      <div className="compare-data">
        <section className="plot">
          <header><h2>Excitation at probe B</h2><Legend names={names} /></header>
          <div className="chart-box tall"><TraceChart ariaLabel="u at probe B for both runs" series={names.map((n, i) => ({ label: n, color: COLORS[i] }))}
            getData={() => (last ? [last.sides[0].columns[0], last.sides[0].columns[5], last.sides[1].columns[5]] : [[], [], []])}
            xRange={[0, T_END]} yRange={[-0.05, 1.1]} yLabel="u" xLabel="model time" now={pick === null ? null : frame?.t} onSeek={setPick} /></div>
        </section>
        <section className="plot">
          <header><h2>Tissue activated by time t</h2><Legend names={names} /></header>
          <div className="chart-box tall"><ActivationCurve frame={last} names={names} /></div>
        </section>
        <section className="plot">
          <header><h2>Measurements</h2></header>
          <table className="data">
            <thead><tr><th>Quantity</th><th>Uniform</th><th>Modified</th><th>Difference</th></tr></thead>
            <tbody>{rows.map(([label, unit, f, d]) => {
              const x = last && f(last.sides[0]);
              const y = last && f(last.sides[1]);
              return <tr key={label}><th scope="row">{label}<small>{unit}</small></th><td>{fixed(x, d)}</td><td>{fixed(y, d)}</td><td>{x != null && y != null ? `${y - x >= 0 ? '+' : '−'}${Math.abs(y - x).toFixed(d)}` : '–'}</td></tr>;
            })}</tbody>
          </table>
          <p className="caption">A longer A to B delay behind an obstacle reflects a longer path as well as local slowing, so it is not converted to a speed.
            {last && ` Both runs: 128 × 128 cells, dt = ${last.sides[0].dt.toPrecision(2)}.`}</p>
        </section>
      </div>
    </div>
  );
}

const Legend = ({ names }: { names: string[] }) => (
  <ul className="legend">{names.map((n, i) => <li key={i}><i style={{ background: COLORS[i] }} />{n}</li>)}</ul>
);

/** Cumulative distribution of first activation times over tissue cells. */
function ActivationCurve({ frame, names }: { frame: Frame | null; names: string[] }) {
  const data = useMemo(() => {
    const t = Array.from({ length: T_END + 1 }, (_, i) => i);
    const curves = [0, 1].map((k) => {
      const s = frame?.sides[k];
      if (!s) return t.map(() => NaN);
      const bins = new Float64Array(T_END + 2);
      let cells = 0;
      s.first.forEach((x, c) => { if (s.mask[c]) { cells++; if (x === x) bins[Math.min(T_END + 1, Math.ceil(x))]++; } });
      let acc = 0;
      return t.map((q) => { acc += bins[q]; return q <= frame!.t ? (100 * acc) / cells : NaN; });
    });
    return [t, ...curves];
  }, [frame]);
  return <TraceChart ariaLabel="Cumulative share of tissue activated against model time" series={names.map((n, i) => ({ label: n, color: COLORS[i] }))}
    getData={() => data} xRange={[0, T_END]} yRange={[0, 105]} yLabel="% of tissue" xLabel="model time" />;
}

function SideField({ config, side, t, tMax, field }: { config: ExperimentConfig; side: CompareSide | null; t: number; tMax: number; field: FieldKind }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const image = useRef<FieldImage | null>(null);
  const draw = useRef(() => {});
  draw.current = () => {
    const c = ref.current;
    if (!c || !side) return;
    const grid = makeGrid(config);
    image.current ??= new FieldImage(grid);
    const D = Float32Array.from(side.mask, (_, k) => {
      const x = ((k % grid.nx) + 0.5) * grid.h, y = (Math.floor(k / grid.nx) + 0.5) * grid.h;
      const r = config.regions.findLast((q) => q.kind === 'coupling' && q.shape.type === 'rect' && x >= q.shape.x0 && x < q.shape.x1 && y >= q.shape.y0 && y < q.shape.y1);
      return r?.D ?? config.D;
    });
    const scale = scaleFor(field, 'mako', { tMax, Dmax: 1 });
    image.current.paint({ u: side.u, v: side.u, activation: side.first, coupling: D }[field], side.mask, scale);
    const dpr = Math.min(2, devicePixelRatio);
    c.width = c.clientWidth * dpr;
    c.height = c.clientHeight * dpr;
    const ctx = c.getContext('2d')!;
    ctx.scale(dpr, dpr);
    drawField(ctx, c.clientWidth, c.clientHeight, {
      config, grid, mask: side.mask, field, scale, image: image.current, u: side.u, v: side.u, first: side.first,
      overlays: { front: field === 'u', recovery: false, isochrones: true, probes: true, electrodes: false, stimuli: false, tips: false },
      probes: config.probes, lead: config.lead, stimuli: [], tips: [], compact: true,
    });
  };
  useEffect(() => { draw.current(); });
  useEffect(() => {
    const ro = new ResizeObserver(() => draw.current());
    ro.observe(ref.current!);
    return () => ro.disconnect();
  }, []);
  return <canvas ref={ref} role="img" aria-label={`${config.name}, ${field} at model time ${t.toFixed(1)}`} />;
}
