import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import type { DisplayFrame, LabController, LabState } from '../state/lab.ts';
import { viewSettings } from '../state/viewSettings.ts';
import type { Lead, Probe, Shape } from '../simulation/types.ts';
import { locate, shapeContains } from '../simulation/grid.ts';
import { pulseOnsets } from '../simulation/stimuli.ts';
import { drawField, FieldImage, FIELD_LABEL, layoutFor, scaleFor, type Layout } from '../visualization/fieldRenderer.ts';
import { SurfaceRenderer, type Camera } from '../visualization/surfaceRenderer.ts';
import { fixed } from './format.ts';

/** Radius, amplitude and duration of a click stimulus. */
export const CLICK_STIMULUS = { r: 2, amplitude: 1.2, duration: 1 } as const;
type Handle = { kind: 'probe'; id: string } | { kind: 'electrode'; id: 'a' | 'b' };
type Drag = Handle | { kind: 'shape'; x: number; y: number } | { kind: 'orbit'; px: number; py: number };

export function TissueView({ ctrl, s, onGeometry }: {
  ctrl: LabController; s: LabState; onGeometry: (kind: 'insulator' | 'coupling', shape: Shape) => void;
}) {
  const host = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const glCanvas = useRef<HTMLCanvasElement>(null);
  const image = useRef<FieldImage | null>(null);
  const layout = useRef<Layout | null>(null);
  const surface = useRef<SurfaceRenderer | null>(null);
  const camera = useRef<Camera>({ yaw: 0.6, pitch: 0.95, distance: 3.7 });
  const drag = useRef<Drag | null>(null);
  const moved = useRef<{ probes?: Probe[]; lead?: Lead; draft?: Shape }>({});
  const cursor = useRef<{ x: number; y: number; keyboard: boolean } | null>(null);
  const [tip, setTip] = useState<{ px: number; py: number; lines: string[] } | null>(null);
  const [glError, setGlError] = useState<string | null>(null);
  const view = useSyncExternalStore(viewSettings.subscribe, viewSettings.get);
  const latest = useRef({ s, view });
  latest.current = { s, view };
  const run = s.run;

  const describe = (f: DisplayFrame, x: number, y: number): string[] => {
    const r = latest.current.s.run!;
    const c = locate(r.grid, x, y);
    if (c < 0) return [];
    const head = `x ${x.toFixed(2)}  y ${y.toFixed(2)}  cell ${c % r.grid.nx}, ${Math.floor(c / r.grid.nx)}`;
    if (!r.mask[c]) return [head, 'Non-conducting: no tissue here'];
    const t = f.first[c];
    return [head, `u ${f.u[c].toFixed(3)}   v ${f.v[c].toFixed(3)}   D ${r.D[c].toFixed(2)}`,
      t === t && t <= f.t ? `First activated at t = ${t.toFixed(2)}` : 'Not activated yet'];
  };

  const paint = () => {
    const cv = canvas.current;
    const { s, view } = latest.current;
    const f = ctrl.frame();
    if (!cv || !f || !s.run || !s.lead) return;
    const { run } = s;
    const w = host.current!.clientWidth, h = host.current!.clientHeight; // either canvas may be hidden
    const dpr = Math.min(devicePixelRatio, 2);
    if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) {
      cv.width = Math.round(w * dpr);
      cv.height = Math.round(h * dpr);
    }
    if (view.surface) {
      const g3 = glCanvas.current!;
      try {
        if (!surface.current) surface.current = new SurfaceRenderer(g3);
        if (surfaceGrid.current !== run.mask) { surface.current.setGrid(run.grid, run.mask); surfaceGrid.current = run.mask; }
        if (g3.width !== Math.round(w * dpr) || g3.height !== Math.round(h * dpr)) { g3.width = Math.round(w * dpr); g3.height = Math.round(h * dpr); }
        surface.current.draw(f.u, view.colorMap, camera.current);
      } catch (e) { setGlError((e as Error).message); }
      return;
    }
    if (!image.current || image.current.grid !== run.grid) image.current = new FieldImage(run.grid);
    const scale = scaleFor(view.field, view.colorMap, { tMax: f.t, Dmax: run.Dmax });
    const data = { u: f.u, v: f.v, activation: f.first, coupling: run.D }[view.field];
    image.current.paint(data, run.mask, scale, view.field === 'activation' ? f.t : Infinity);
    const ctx = cv.getContext('2d')!;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const all = [...run.config.stimuli, ...s.added];
    layout.current = drawField(ctx, w, h, {
      config: run.config, grid: run.grid, mask: run.mask, field: view.field, scale, image: image.current,
      overlays: view.overlays, u: f.u, v: f.v, first: f.first, tips: f.tips, compact: w < 460,
      probes: moved.current.probes ?? s.probes, lead: moved.current.lead ?? s.lead,
      // Footprints are shown from shortly before a pulse until it ends.
      stimuli: all.flatMap((q) => {
        const on = pulseOnsets(q, f.t + 6).findLast((t0) => f.t <= t0 + q.duration + 0.5);
        return on === undefined ? [] : [{ shape: q.shape, active: f.t >= on && f.t <= on + q.duration }];
      }),
      range: view.field === 'u' ? { min: f.uMin, max: f.uMax } : undefined,
      crosshair: cursor.current, draft: moved.current.draft,
    });
    const k = cursor.current;
    if (k) {
      const [px, py] = layout.current.toPx(k.x, k.y);
      const lines = describe(f, k.x, k.y);
      setTip(lines.length ? { px, py, lines } : null);
    }
  };
  const surfaceGrid = useRef<Uint8Array | null>(null);
  const paintRef = useRef(paint);
  paintRef.current = paint;

  useEffect(() => {
    let raf = 0;
    const request = () => { raf ||= requestAnimationFrame(() => { raf = 0; paintRef.current(); }); };
    const offs = [ctrl.onFrame(request), ctrl.onState(request), viewSettings.subscribe(request)];
    const ro = new ResizeObserver(request);
    ro.observe(host.current!);
    void document.fonts?.ready.then(request);
    request();
    return () => {
      cancelAnimationFrame(raf);
      offs.forEach((f) => f());
      ro.disconnect();
    };
  }, [ctrl]);

  // ---- interaction --------------------------------------------------------
  const model = (e: { clientX: number; clientY: number }): { x: number; y: number; px: number; py: number } => {
    const b = canvas.current!.getBoundingClientRect();
    const px = e.clientX - b.left, py = e.clientY - b.top;
    const L = layout.current ?? layoutFor(b.width, b.height, run!.config.domain);
    const [x, y] = L.toModel(px, py);
    return { x, y, px, py };
  };
  const inside = (x: number, y: number) => locate(run!.grid, x, y) >= 0;
  const onTissue = (x: number, y: number) => { const c = locate(run!.grid, x, y); return c >= 0 && run!.mask[c] === 1; };
  const snap = (x: number) => +x.toFixed(2);

  const handleAt = (px: number, py: number): Handle | null => {
    const L = layout.current;
    if (!L || !s.lead) return null;
    const near = (x: number, y: number) => { const [a, b] = L.toPx(x, y); return Math.hypot(a - px, b - py) < 15; };
    if (view.overlays.probes) for (const p of s.probes) if (near(p.x, p.y)) return { kind: 'probe', id: p.id };
    if (view.overlays.electrodes) for (const id of ['a', 'b'] as const) if (near(s.lead[id].x, s.lead[id].y)) return { kind: 'electrode', id };
    return null;
  };

  const act = (x: number, y: number) => {
    if (!run) return;
    if (view.tool === 'stimulate') {
      if (!onTissue(x, y)) return ctrl.notice('Choose a point on tissue to stimulate.');
      const { r, amplitude, duration } = CLICK_STIMULUS;
      ctrl.stimulate({ id: `click-${s.added.length + 1}`, shape: { type: 'ellipse', cx: snap(x), cy: snap(y), rx: r, ry: r }, amplitude, duration });
    } else if (view.tool === 'probe') {
      if (!onTissue(x, y)) return ctrl.notice('Probes must be placed on tissue.');
      const id = 'ABCD'.split('').find((q) => !s.probes.some((p) => p.id === q));
      if (!id) return ctrl.notice('All four probes are in use. Remove one first.');
      ctrl.setProbes([...s.probes, { id, x: snap(x), y: snap(y) }]);
    } else if (view.tool === 'obstacle' || view.tool === 'slow') {
      const r = run.config.domain.Lx / 10;
      onGeometry(view.tool === 'slow' ? 'coupling' : 'insulator', { type: 'ellipse', cx: snap(x), cy: snap(y), rx: r, ry: r });
    }
  };

  const onDown = (e: React.PointerEvent) => {
    if (!run || e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    if (view.surface) return void (drag.current = { kind: 'orbit', px: e.clientX, py: e.clientY });
    const { x, y, px, py } = model(e);
    if (view.tool === 'inspect') drag.current = handleAt(px, py);
    else if (view.tool === 'obstacle' || view.tool === 'slow') { if (inside(x, y)) drag.current = { kind: 'shape', x, y }; }
    else if (inside(x, y)) act(x, y);
  };

  const onMove = (e: React.PointerEvent) => {
    if (!run) return;
    const d = drag.current;
    if (view.surface) {
      if (d?.kind !== 'orbit') return;
      const c = camera.current;
      c.yaw += (e.clientX - d.px) * 0.008;
      c.pitch = Math.max(0, Math.min(1.45, c.pitch - (e.clientY - d.py) * 0.006));
      drag.current = { kind: 'orbit', px: e.clientX, py: e.clientY };
      return paint();
    }
    const { x, y, px, py } = model(e);
    if (d?.kind === 'probe') { if (onTissue(x, y)) moved.current.probes = s.probes.map((p) => (p.id === d.id ? { ...p, x: snap(x), y: snap(y) } : p)); }
    else if (d?.kind === 'electrode') moved.current.lead = { ...s.lead!, [d.id]: { ...s.lead![d.id], x: snap(x), y: snap(y) } };
    else if (d?.kind === 'shape') {
      const r = Math.hypot(x - d.x, y - d.y);
      moved.current.draft = r > run.grid.h ? { type: 'ellipse', cx: snap(d.x), cy: snap(d.y), rx: snap(r), ry: snap(r) } : undefined;
    }
    canvas.current!.style.cursor = view.tool === 'inspect' && handleAt(px, py) ? 'grab' : 'crosshair';
    cursor.current = inside(x, y) ? { x, y, keyboard: false } : null;
    if (!cursor.current) setTip(null);
    paint();
  };

  const onUp = (e: React.PointerEvent) => {
    const d = drag.current;
    const m = moved.current;
    drag.current = null;
    moved.current = {};
    if (m.probes) ctrl.setProbes(m.probes);
    if (m.lead) ctrl.setLead(m.lead);
    if (d?.kind === 'shape') {
      if (m.draft) onGeometry(view.tool === 'slow' ? 'coupling' : 'insulator', m.draft);
      else act(d.x, d.y);
    }
    if (e.pointerType !== 'mouse') { cursor.current = null; setTip(null); }
    paint();
  };

  const onKey = (e: React.KeyboardEvent) => {
    if (!run) return;
    const dir = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key];
    if (view.surface) {
      if (!dir) return;
      e.preventDefault();
      camera.current.yaw += dir[0] * 0.1;
      camera.current.pitch = Math.max(0, Math.min(1.45, camera.current.pitch - dir[1] * 0.08));
      return paint();
    }
    const { Lx, Ly } = run.config.domain;
    if (dir) {
      e.preventDefault();
      const k = cursor.current ?? { x: Lx / 2, y: Ly / 2 };
      const q = (e.shiftKey ? 10 : 2) * run.grid.h;
      cursor.current = { x: Math.min(Lx - 0.01, Math.max(0, k.x + dir[0] * q)), y: Math.min(Ly - 0.01, Math.max(0, k.y + dir[1] * q)), keyboard: true };
      paint();
    } else if (e.key === 'Enter' && cursor.current) act(cursor.current.x, cursor.current.y);
    else if (e.key === 'Escape') { cursor.current = null; setTip(null); paint(); }
  };

  const wide = tip && host.current ? tip.px > host.current.clientWidth - 250 : false;
  const slow = run?.config.regions.some((r) => r.kind === 'coupling' && tip && cursor.current && shapeContains(r.shape, cursor.current.x, cursor.current.y));
  return (
    <div className="tissue" ref={host}>
      <canvas
        ref={canvas} tabIndex={0} role="application" aria-roledescription="tissue field" hidden={view.surface}
        aria-label={`${FIELD_LABEL[view.field]} at model time ${fixed(s.replay ?? s.t, 1)}. ${(100 * s.excited).toFixed(0)} percent of tissue excited. Arrow keys move the inspection point, Enter applies the active tool.`}
        onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}
        onPointerLeave={() => { if (!cursor.current?.keyboard) { cursor.current = null; setTip(null); paint(); } }}
        onKeyDown={onKey}
      />
      <canvas ref={glCanvas} tabIndex={0} role="application" aria-roledescription="surface plot" hidden={!view.surface}
        aria-label="Height surface of the excitation field. Drag or use arrow keys to rotate."
        onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onKeyDown={onKey} />
      {view.surface && <p className="surface-note">{glError ?? 'Height and colour both show computed u(x, y). Drag to rotate.'}</p>}
      {tip && !view.surface && (
        <div className="tip" style={{ left: tip.px + (wide ? -14 : 14), top: tip.py + 14, transform: wide ? 'translateX(-100%)' : undefined }}>
          {tip.lines.map((l) => <div key={l}>{l}</div>)}
          {slow && <div>Inside a low-coupling region</div>}
        </div>
      )}
      <p className="sr" aria-live="polite">{cursor.current?.keyboard && s.state !== 'running' ? tip?.lines.join('. ') : ''}</p>
    </div>
  );
}
