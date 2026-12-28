import { useEffect, useRef } from 'react';
import uPlot from 'uplot';
import { text } from './draw.ts';
import { INK, INK_2, LINE, LINE_2, PAGE, SANS } from './theme.ts';

export interface ChartSeries { label: string; color: string; dash?: number[]; width?: number }
export interface ChartMark { t: number; kind: 'stimulus' | 'activation' | 'event'; color?: string }

export interface TraceChartProps {
  ariaLabel: string;
  series: ChartSeries[];
  getData: () => ArrayLike<number>[];
  subscribe?: (redraw: () => void) => () => void;
  xRange: [number, number];
  yRange: [number, number] | null;
  yLabel?: string;
  xLabel?: string;
  marks?: ChartMark[];
  refs?: { y: number; label?: string }[];
  now?: number | null;
  onSeek?: (t: number) => void;
  syncKey?: string;
  onCursor?: (idx: number | null) => void;
  points?: boolean;
  swing?: { lo: number; hi: number; label: string } | null;
  gutter?: number;
}

const gap = (a: ArrayLike<number>): (number | null)[] => Array.from(a, (x) => (Number.isFinite(x) ? x : null));

export function TraceChart(p: TraceChartProps) {
  const host = useRef<HTMLDivElement>(null);
  const props = useRef(p);
  props.current = p;
  const plot = useRef<uPlot | null>(null);
  const structure = JSON.stringify([p.series, p.yRange, p.yLabel, p.xLabel, p.syncKey, p.refs, p.points, p.gutter]);

  useEffect(() => {
    const el = host.current!;
    const data = () => props.current.getData().map(gap) as unknown as uPlot.AlignedData;
    const annotate = (u: uPlot) => {
      const { ctx, bbox: b } = u;
      const dpr = devicePixelRatio;
      const { marks = [], refs = [], now } = props.current;
      ctx.save();
      ctx.beginPath();
      ctx.rect(b.left, b.top, b.width, b.height);
      ctx.clip();
      ctx.lineWidth = 1.25 * dpr;
      for (const r of refs) {
        const y = u.valToPos(r.y, 'y', true);
        ctx.strokeStyle = INK_2;
        ctx.globalAlpha = 0.55;
        ctx.setLineDash([6 * dpr, 4 * dpr]);
        ctx.beginPath(); ctx.moveTo(b.left, y); ctx.lineTo(b.left + b.width, y); ctx.stroke();
        ctx.globalAlpha = 1;
        if (r.label) {
          ctx.fillStyle = INK_2;
          ctx.font = `${12 * dpr}px ${SANS}`;
          ctx.textAlign = 'right';
          ctx.textBaseline = 'bottom';
          ctx.fillText(r.label, b.left + b.width - 4 * dpr, y - 4 * dpr);
        }
      }
      ctx.setLineDash([]);
      for (const m of marks) {
        const x = u.valToPos(m.t, 'x', true);
        ctx.fillStyle = m.color ?? INK_2;
        ctx.beginPath();
        if (m.kind === 'activation') {
          ctx.rect(x - dpr, b.top + b.height - 7 * dpr, 2 * dpr, 7 * dpr);
        } else {
          const r = 4 * dpr;
          ctx.moveTo(x - r, b.top); ctx.lineTo(x + r, b.top); ctx.lineTo(x, b.top + 1.6 * r);
        }
        ctx.fill();
      }
      if (now != null) {
        const x = u.valToPos(now, 'x', true);
        ctx.strokeStyle = INK;
        ctx.globalAlpha = 0.8;
        ctx.beginPath(); ctx.moveTo(x, b.top); ctx.lineTo(x, b.top + b.height); ctx.stroke();
      }
      ctx.restore();
      const { swing } = props.current;
      if (!swing) return;
      const x = b.left + b.width + 18 * dpr, hi = u.valToPos(swing.hi, 'y', true), lo = u.valToPos(swing.lo, 'y', true);
      ctx.save();
      ctx.strokeStyle = ctx.fillStyle = INK;
      ctx.lineWidth = dpr;
      ctx.beginPath();
      for (const y of [hi, lo]) { ctx.moveTo(x - 9 * dpr, y); ctx.lineTo(x + 9 * dpr, y); }
      ctx.moveTo(x, hi); ctx.lineTo(x, lo);
      ctx.stroke();
      if (lo - hi > 22 * dpr) {
        ctx.beginPath();
        for (const [y, d] of [[hi, 1], [lo, -1]]) { ctx.moveTo(x, y); ctx.lineTo(x - 3.5 * dpr, y + 9 * d * dpr); ctx.lineTo(x + 3.5 * dpr, y + 9 * d * dpr); ctx.closePath(); }
        ctx.fill();
      }
      text(ctx, 'squeeze', x + 14 * dpr, (hi + lo) / 2 - 2 * dpr, 12 * dpr, INK_2);
      text(ctx, swing.label, x + 14 * dpr, (hi + lo) / 2 + 14 * dpr, 14 * dpr, INK, 'left', 600);
      ctx.restore();
    };
    const axis = (label: string | undefined, size: number, side?: boolean): uPlot.Axis => ({
      stroke: INK_2, font: `12px ${SANS}`, labelFont: `12px ${SANS}`, label, labelSize: label ? 16 : 0, labelGap: 0,
      size, gap: 4, grid: { show: !!side, stroke: LINE, width: 1 }, ticks: { show: !side, stroke: LINE_2, width: 1, size: 4 },
      space: side ? 26 : 56,
    });
    const s = props.current;
    const u = new uPlot({
      width: Math.max(50, el.clientWidth), height: Math.max(50, el.clientHeight),
      padding: [6, s.gutter ?? 12, 0, 0],
      legend: { show: false },
      cursor: {
        ...(s.syncKey ? { sync: { key: s.syncKey } } : {}),
        drag: { x: false, y: false }, y: false,
        points: { size: 8, width: 2, stroke: () => PAGE, fill: (_u: uPlot, i: number) => s.series[i - 1].color },
      },
      scales: {
        x: { time: false, range: () => props.current.xRange },
        y: s.yRange ? { range: s.yRange } : {
          range: (_u, lo, hi) => {
            const m = Math.max(Math.abs(lo ?? 0), Math.abs(hi ?? 0), 1e-6) * 1.1;
            return [-m, m];
          },
        },
      },
      axes: [axis(s.xLabel, s.xLabel ? 24 : 22), axis(s.yLabel, 34, true)],
      series: [{}, ...s.series.map((q) => ({
        label: q.label, stroke: q.color, width: q.width ?? 2, dash: q.dash, spanGaps: false,
        points: s.points ? { show: true, size: 6, fill: q.color } : { show: false },
      }))],
      hooks: {
        draw: [annotate],
        setCursor: [(u) => props.current.onCursor?.(u.cursor.left != null && u.cursor.left >= 0 ? u.cursor.idx ?? null : null)],
      },
    }, data(), el);
    plot.current = u;

    let timer = 0;
    const redraw = () => { timer ||= window.setTimeout(() => { timer = 0; u.setData(data()); }, 90); };
    const off = props.current.subscribe?.(redraw);
    const ro = new ResizeObserver(() => u.setSize({ width: Math.max(50, el.clientWidth), height: Math.max(50, el.clientHeight) }));
    ro.observe(el);
    void document.fonts?.ready.then(() => plot.current === u && u.redraw());
    const seek = () => { if (u.cursor.left != null && u.cursor.left >= 0) props.current.onSeek?.(u.posToVal(u.cursor.left, 'x')); };
    u.over.addEventListener('click', seek);
    return () => { clearTimeout(timer); off?.(); ro.disconnect(); u.destroy(); plot.current = null; };
  }, [structure]);

  const { subscribe } = p;
  useEffect(() => {
    const u = plot.current;
    if (!u) return;
    if (subscribe) u.redraw(false, true); else u.setData(p.getData().map(gap) as unknown as uPlot.AlignedData);
    if (u.scales.x.max !== p.xRange[1] || u.scales.x.min !== p.xRange[0]) u.setScale('x', { min: p.xRange[0], max: p.xRange[1] });
  });

  return <div className="chart" ref={host} role="img" aria-label={p.ariaLabel} style={p.onSeek ? { cursor: 'crosshair' } : undefined} />;
}
