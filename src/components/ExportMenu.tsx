import { useRef } from 'react';
import type { LabController, LabState } from '../state/lab.ts';
import { activationCsv, exportConfig, parseConfig, recipeOf, tracesCsv } from '../analysis/export.ts';
import { FieldImage, FIELD_LABEL, drawField, scaleFor } from '../visualization/fieldRenderer.ts';
import { viewSettings } from '../state/viewSettings.ts';
import { INK, INK_2, MONO, PAGE, SANS } from '../visualization/theme.ts';
import { download } from './format.ts';

/** Render the current field, axes, colour bar and overlays at a fixed size. */
export function fieldPng(ctrl: LabController): Promise<Blob | null> {
  const f = ctrl.frame();
  const { run, probes, lead } = ctrl.getState();
  if (!f || !run || !lead) return Promise.resolve(null);
  const { field, colorMap, overlays } = viewSettings.get();
  const [w, h, head] = [920, 900, 64];
  const canvas = document.createElement('canvas');
  canvas.width = w * 2;
  canvas.height = (h + head) * 2;
  const ctx = canvas.getContext('2d')!;
  ctx.scale(2, 2);
  const image = new FieldImage(run.grid);
  const scale = scaleFor(field, colorMap, { tMax: f.t, Dmax: run.Dmax });
  const data = { u: f.u, v: f.v, activation: f.first, coupling: run.D }[field];
  image.paint(data, run.mask, scale, field === 'activation' ? f.t : Infinity);
  ctx.translate(0, head);
  const L = drawField(ctx, w, h, {
    config: run.config, grid: run.grid, mask: run.mask, field, scale, image, overlays,
    u: f.u, v: f.v, first: f.first, probes, lead, stimuli: [], tips: f.tips, range: field === 'u' ? { min: f.uMin, max: f.uMax } : undefined,
  });
  ctx.globalCompositeOperation = 'destination-over';
  ctx.fillStyle = PAGE;
  ctx.fillRect(0, -head, w, h + head);
  ctx.globalCompositeOperation = 'source-over';
  ctx.fillStyle = INK;
  ctx.font = `600 18px ${SANS}`;
  ctx.fillText(run.config.name, L.x, -30);
  ctx.fillStyle = INK_2;
  ctx.font = `12px ${MONO}`;
  ctx.fillText(
    `${FIELD_LABEL[field]}, ${scale.label} | t = ${f.t.toFixed(2)} model time | ${run.grid.nx} x ${run.grid.ny} cells, h = ${run.grid.h.toPrecision(3)}, dt = ${run.policy.dt.toPrecision(3)}`,
    L.x, -10,
  );
  return new Promise((res) => canvas.toBlob(res, 'image/png'));
}

export function ExportMenu({ ctrl, s }: { ctrl: LabController; s: LabState }) {
  const menu = useRef<HTMLDetailsElement>(null);
  const file = useRef<HTMLInputElement>(null);
  const run = s.run;
  const base = run?.config.id ?? 'experiment';
  const recipe = () => recipeOf({ ...run!.config, probes: s.probes, lead: s.lead! }, s.added);
  const items: [string, string, () => void][] = [
    ['Experiment recipe', 'JSON, repeats this run from t = 0', () => download(`${base}.json`, exportConfig(recipe()))],
    ['Probe and lead traces', 'CSV', () => download(`${base}-traces.csv`, tracesCsv(ctrl.traces, s.probes.map((p) => p.id)), 'text/csv')],
    ['Activation map', 'CSV with coordinates and tissue mask', () => download(`${base}-activation.csv`, activationCsv(run!.config, ctrl.frame()!.first, run!.mask), 'text/csv')],
    ['Field image', 'PNG with axes and colour bar', () => void fieldPng(ctrl).then((b) => b && download(`${base}-field.png`, b))],
    ['Run summary', 'JSON, metrics and events', () => download(`${base}-summary.json`, JSON.stringify(ctrl.summary(), null, 2))],
  ];
  const close = () => { if (menu.current) menu.current.open = false; };
  return (
    <details className="menu" ref={menu} onKeyDown={(e) => { if (e.key === 'Escape') close(); }}
      onBlur={(e) => { if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget as Node)) close(); }}>
      <summary>Export</summary>
      <div className="menu-body menu-right">
        {items.map(([name, note, act]) => (
          <button key={name} disabled={!run} onClick={() => { act(); close(); }}><b>{name}</b><small>{note}</small></button>
        ))}
        <hr />
        <button onClick={() => file.current?.click()}><b>Open a recipe…</b><small>JSON exported from this lab</small></button>
        <input ref={file} type="file" accept="application/json,.json" hidden aria-label="Recipe file" onChange={async (e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (!f) return;
          try { ctrl.load(parseConfig(await f.text())); } catch (err) { ctrl.notice(`Could not open ${f.name}. ${(err as Error).message}`); }
          close();
        }} />
      </div>
    </details>
  );
}
