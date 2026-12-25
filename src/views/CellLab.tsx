import { useEffect, useMemo, useRef, useState } from 'react';
import { runCell, type CellPulse } from '../simulation/cell.ts';
import { nullclineU, nullclineV } from '../simulation/reaction.ts';
import { BASELINE_PARAMS, type ModelParams } from '../simulation/types.ts';
import { detectActionPotentials } from '../analysis/activation.ts';
import { NumberField } from '../components/controls.tsx';
import { TraceChart } from '../components/TraceChart.tsx';
import { fixed } from '../components/format.ts';
import { INK, INK_2, LINE, LINE_2, MONO, PANEL, PROBE_COLORS, SANS } from '../visualization/theme.ts';

const DT = 0.005;
const T_END = 140;
const S1 = 5;
const [CU, CV] = [PROBE_COLORS[0], PROBE_COLORS[1]];

export default function CellLab() {
  const [amplitude, setAmplitude] = useState(0.4);
  const [gap, setGap] = useState(34);
  const [second, setSecond] = useState(true);
  const [a, setA] = useState(BASELINE_PARAMS.a);
  const [epsilon0, setE] = useState(BASELINE_PARAMS.epsilon0);
  const [idx, setIdx] = useState<number | null>(null);
  const p: ModelParams = useMemo(() => ({ ...BASELINE_PARAMS, a, epsilon0 }), [a, epsilon0]);

  const trace = useMemo(() => {
    const pulses: CellPulse[] = [{ start: S1, duration: 1, amplitude }];
    if (second) pulses.push({ start: S1 + gap, duration: 1, amplitude });
    return runCell(p, pulses, { dt: DT, tEnd: T_END, sampleEvery: 20 });
  }, [p, amplitude, gap, second]);
  const aps = useMemo(() => detectActionPotentials(trace.t, trace.u, 0.5), [trace]);

  // Recovery scan: the same two-pulse run repeated for a range of intervals.
  const scan = useMemo(() => {
    const gaps = Array.from({ length: 39 }, (_, i) => 24 + 2 * i);
    const apd: number[] = [], peak: number[] = [];
    for (const g of gaps) {
      const r = runCell(p, [{ start: 0, duration: 1, amplitude }, { start: g, duration: 1, amplitude }], { dt: 0.01, tEnd: g + 60, sampleEvery: 10 });
      const from = Math.round(g / 0.1);
      peak.push(r.u.subarray(from).reduce((m, x) => Math.max(m, x), 0));
      const ap = detectActionPotentials(r.t, r.u, 0.5).find((q) => q.tActivation >= g);
      apd.push(ap?.apd90 ?? NaN);
    }
    return { gaps, apd, peak };
  }, [p, amplitude]);

  const s2 = second ? aps.find((q) => q.tActivation >= S1 + gap) : undefined;
  const verdict = !second ? null : s2
    ? `The second pulse triggers an action potential with model APD90 ${fixed(s2.apd90, 1)}, compared with ${fixed(aps[0]?.apd90, 1)} for the first.`
    : 'The second pulse does not reach the activation threshold u = 0.5. The cell is still refractory.';
  const marks = [S1, ...(second ? [S1 + gap] : [])].map((t) => ({ t, kind: 'stimulus' as const }));

  return (
    <div className="page cell">
      <aside className="panel left" aria-label="Cell controls">
        <h1>Single cell</h1>
        <p className="lede">The tissue equations with coupling switched off. Give one cell two pulses and see how recovery shapes the second response.</p>
        <NumberField label="Pulse amplitude" min={0.1} max={1.5} step={0.05} value={amplitude} onChange={setAmplitude} hint="Both pulses last 1 model-time unit." />
        <label className="check"><input type="checkbox" checked={second} onChange={(e) => setSecond(e.target.checked)} />Second pulse</label>
        {second && <NumberField label="Interval to second pulse" min={5} max={100} step={1} value={gap} onChange={setGap} />}
        <NumberField label="Threshold parameter a" min={0.05} max={0.25} step={0.01} value={a} onChange={setA} />
        <NumberField label="Recovery factor ε₀" min={0.002} max={0.05} step={0.002} value={epsilon0} onChange={setE} />
        <button onClick={() => { setAmplitude(0.4); setGap(34); setSecond(true); setA(BASELINE_PARAMS.a); setE(BASELINE_PARAMS.epsilon0); }}>Restore defaults</button>
      </aside>
      <div className="cell-main">
        {verdict && <p className="verdict" role="status">{verdict}</p>}
        <section className="plot">
          <header><h2>Excitation u</h2><span className="val">{idx !== null ? `t ${trace.t[idx].toFixed(1)}   u ${trace.u[idx].toFixed(3)}` : ''}</span></header>
          <div className="chart-box tall"><TraceChart ariaLabel="Excitation u against model time" series={[{ label: 'u', color: CU }]} getData={() => [trace.t, trace.u]}
            xRange={[0, T_END]} yRange={[-0.05, 1.15]} yLabel="u" marks={marks} refs={[{ y: 0.5, label: 'activation threshold 0.5' }]} syncKey="cell" onCursor={setIdx} /></div>
        </section>
        <section className="plot">
          <header><h2>Recovery v</h2><span className="val">{idx !== null ? `v ${trace.v[idx].toFixed(3)}` : ''}</span></header>
          <div className="chart-box tall"><TraceChart ariaLabel="Recovery v against model time" series={[{ label: 'v', color: CV }]} getData={() => [trace.t, trace.v]}
            xRange={[0, T_END]} yRange={[-0.1, 2.7]} yLabel="v" xLabel="model time" marks={marks} syncKey="cell" onCursor={setIdx} /></div>
        </section>
        <section className="plot">
          <header><h2>Phase plane</h2></header>
          <PhasePlane u={trace.u} v={trace.v} p={p} idx={idx} />
          <p className="caption">Trajectory sampled every 0.1 model-time units. The nullclines follow from the equations: du/dt = 0 on v = −k(u − a)(u − 1) and u = 0; dv/dt = 0 on v = −ku(u − a − 1).</p>
        </section>
        <section className="plot">
          <header><h2>Recovery scan: APD90 of the second response</h2></header>
          <div className="chart-box scan"><TraceChart ariaLabel="Model APD90 of the second response against pulse interval" series={[{ label: 'APD90', color: CU }]} points
            getData={() => [scan.gaps, scan.apd]} xRange={[22, 102]} yRange={[0, 30]} yLabel="model APD90" xLabel="pulse interval (model time)" now={second ? gap : null} /></div>
          <p className="caption">Each point is a separate two-pulse run. Missing points: no second activation. The vertical line marks the current interval.</p>
        </section>
      </div>
    </div>
  );
}

function PhasePlane({ u, v, p, idx }: { u: Float64Array; v: Float64Array; p: ModelParams; idx: number | null }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const draw = useRef(() => {});
  draw.current = () => {
    const c = ref.current;
    if (!c) return;
    const [w, h, dpr] = [c.clientWidth, c.clientHeight, devicePixelRatio];
    c.width = w * dpr;
    c.height = h * dpr;
    const g = c.getContext('2d')!;
    g.scale(dpr, dpr);
    const [l, r, t, b] = [46, 10, 8, 36];
    const X = (x: number) => l + ((x + 0.1) / 1.3) * (w - l - r);
    const Y = (y: number) => h - b - ((y + 0.1) / 2.8) * (h - t - b);
    g.font = `10.5px ${MONO}`;
    g.fillStyle = INK_2;
    g.lineWidth = 1;
    g.strokeStyle = LINE;
    g.textAlign = 'center';
    for (const x of [0, 0.25, 0.5, 0.75, 1]) { g.beginPath(); g.moveTo(X(x), t); g.lineTo(X(x), h - b); g.stroke(); g.fillText(String(x), X(x), h - b + 14); }
    g.textAlign = 'right';
    for (const y of [0, 0.5, 1, 1.5, 2, 2.5]) { g.beginPath(); g.moveTo(l, Y(y)); g.lineTo(w - r, Y(y)); g.stroke(); g.fillText(y.toFixed(1), l - 6, Y(y) + 4); }
    g.font = `11px ${SANS}`;
    g.textAlign = 'center';
    g.fillText('u', (l + w - r) / 2, h - 5);
    g.fillText('v', 12, (t + h - b) / 2);
    g.save();
    g.beginPath(); g.rect(l, t, w - l - r, h - t - b); g.clip();
    g.setLineDash([6, 4]);
    g.lineWidth = 1.5;
    const curve = (f: (x: number) => number) => { g.beginPath(); for (let x = -0.1; x <= 1.2; x += 0.005) g.lineTo(X(x), Y(f(x))); g.stroke(); };
    g.strokeStyle = CU;
    curve((x) => nullclineU(x, p));
    g.beginPath(); g.moveTo(X(0), t); g.lineTo(X(0), h - b); g.stroke();
    g.strokeStyle = CV;
    curve((x) => nullclineV(x, p));
    g.setLineDash([]);
    g.strokeStyle = INK;
    g.lineWidth = 2;
    g.lineJoin = 'round';
    g.beginPath();
    for (let i = 0; i < u.length; i++) g.lineTo(X(u[i]), Y(v[i]));
    g.stroke();
    if (idx !== null) { g.beginPath(); g.arc(X(u[idx]), Y(v[idx]), 5, 0, 7); g.fillStyle = INK; g.fill(); g.lineWidth = 2; g.strokeStyle = PANEL; g.stroke(); }
    g.restore();
    g.strokeStyle = LINE_2;
    g.strokeRect(l, t, w - l - r, h - t - b);
  };
  useEffect(() => { draw.current(); });
  useEffect(() => {
    const ro = new ResizeObserver(() => draw.current());
    ro.observe(ref.current!);
    void document.fonts?.ready.then(() => draw.current());
    return () => ro.disconnect();
  }, []);
  return (
    <>
      <ul className="legend"><li><i style={{ background: INK }} />trajectory</li><li><i className="dash" style={{ color: CU }} />du/dt = 0</li><li><i className="dash" style={{ color: CV }} />dv/dt = 0</li></ul>
      <canvas className="phase" ref={ref} role="img" aria-label="Phase plane of u and v with the computed trajectory and both nullclines" />
    </>
  );
}
