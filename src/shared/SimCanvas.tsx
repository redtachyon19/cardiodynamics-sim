import { useEffect, useRef } from 'react';

export function SimCanvas({ label, draw, subscribe }: {
  label: string;
  draw: (ctx: CanvasRenderingContext2D, width: number, height: number, dpr: number) => void;
  subscribe: (f: () => void) => () => void;
}) {
  const host = useRef<HTMLDivElement>(null), canvas = useRef<HTMLCanvasElement>(null);
  const latest = useRef(draw);
  latest.current = draw;
  const request = useRef(() => {});
  useEffect(() => {
    let id = 0;
    const paint = () => {
      id = 0;
      if (!host.current || !canvas.current) return;
      const el = canvas.current, dpr = Math.min(1.5, devicePixelRatio || 1);
      const w = Math.round(host.current.clientWidth * dpr), h = Math.round(host.current.clientHeight * dpr);
      if (w < 2 || h < 2) return;
      if (el.width !== w || el.height !== h) { el.width = w; el.height = h; }
      const ctx = el.getContext('2d')!;
      ctx.clearRect(0, 0, w, h);
      latest.current(ctx, w, h, dpr);
    };
    request.current = () => { id ||= requestAnimationFrame(paint); };
    const off = subscribe(request.current);
    const ro = new ResizeObserver(() => { cancelAnimationFrame(id); paint(); });
    ro.observe(host.current!);
    return () => { off(); ro.disconnect(); cancelAnimationFrame(id); };
  }, [subscribe]);
  useEffect(() => request.current());
  return <div className="sim-canvas" ref={host}><canvas ref={canvas} role="img" aria-label={label} /></div>;
}

export function ColorBar({ stops, low, high, label }: { stops: string; low: string; high: string; label: string }) {
  return (
    <div className="colorbar" aria-hidden="true">
      <span>{label}</span><b>{low}</b><i style={{ background: `linear-gradient(90deg, ${stops})` }} /><b>{high}</b>
    </div>
  );
}
