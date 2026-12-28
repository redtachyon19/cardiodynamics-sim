import { useMemo, useState, useSyncExternalStore } from 'react';
import { gradient } from '../../shared/colorMaps.ts';
import { NumberField, Segmented } from '../../shared/controls.tsx';
import { fixed, percent } from '../../shared/format.ts';
import { RunControls } from '../../shared/RunControls.tsx';
import { ColorBar, SimCanvas } from '../../shared/SimCanvas.tsx';
import { PROBE_COLORS } from '../../shared/theme.ts';
import { TraceChart } from '../../shared/TraceChart.tsx';
import type { Client } from '../BloodFlow.tsx';
import type { Sample } from '../model/engine.ts';
import { DURATION, EXPERIMENTS, LIMITS, womersley, type FlowSettings } from '../model/experiments.ts';
import { drawFlow, type Lines, type Zoom } from '../rendering/draw.ts';
import { speedRange } from '../rendering/field.ts';
import { Particles } from '../rendering/particles.ts';

const [BLUE, ORANGE, GREEN] = PROBE_COLORS;
const LINES: [Lines, string][] = [['particles', 'Particles'], ['streamlines', 'Streamlines']];
const ZOOMS: [Zoom, string][] = [['close', 'Close up'], ['whole', 'Whole artery']];
const times = (x: number | undefined) => (x === undefined ? '–' : `${fixed(x, 1)}×`);

export function Simulation({ client }: { client: Client }) {
  const view = useSyncExternalStore(client.subscribe, client.getView);
  const [zoom, setZoom] = useState<Zoom>('close');
  const [lines, setLines] = useState<Lines>('particles');
  const s = client.settings;
  const particles = useMemo(() => new Particles(s), [s]);
  const experiment = EXPERIMENTS.find((e) => e.id === s.experiment)!;
  const restart = (p: Partial<FlowSettings>) => client.start({ ...client.settings, ...p }, true);
  const last = client.samples.at(-1);
  const column = (f: (x: Sample) => number) => client.samples.map(f);
  const top = speedRange(s);
  const chart = { subscribe: client.subscribe, xRange: [0, DURATION] as [number, number], syncKey: 'blood-flow' };

  return (
    <div className="lab">
      <h1 className="sr">Blood flow: {experiment.name}</h1>
      <aside className="panel left" aria-label="Experiment setup">
        <section>
          <h2>Experiment</h2>
          <ul className="presets">
            {EXPERIMENTS.map((e) => (
              <li key={e.id}><button aria-pressed={e.id === s.experiment} onClick={() => restart(e.settings)}>
                <img src={`./blood-flow/${e.id}.png`} alt="" width="40" height="40" />
                <span><b>{e.name}</b>{e.id === s.experiment && <small>{e.summary}</small>}</span>
              </button></li>
            ))}
          </ul>
        </section>
        <section>
          <h2>Artery</h2>
          <NumberField label="Narrowing, percent" min={100 * LIMITS.narrowing[0]} max={100 * LIMITS.narrowing[1]} step={5} value={Math.round(100 * s.narrowing)}
            hint={`Share of the width that is lost. This leaves ${percent((1 - s.narrowing) ** 2)} of the area.`} onChange={(v) => restart({ narrowing: v / 100 })} />
          <NumberField label="Length of the narrowing" min={LIMITS.length[0]} max={LIMITS.length[1]} step={0.5} value={s.length}
            hint="In radii of the healthy artery." onChange={(length) => restart({ length })} />
        </section>
        <section>
          <h2>Flow</h2>
          <NumberField label="Reynolds number" min={LIMITS.reynolds[0]} max={LIMITS.reynolds[1]} step={10} value={s.reynolds}
            hint="How strongly blood keeps going compared with how strongly it sticks. Higher is faster or thinner blood." onChange={(reynolds) => restart({ reynolds })} />
          <NumberField label="Pulse" min={LIMITS.pulse[0]} max={LIMITS.pulse[1]} step={0.1} value={s.pulse}
            hint="How far the flow rises and falls around its average. 0 is steady." onChange={(pulse) => restart({ pulse })} />
          {s.pulse > 0 && <NumberField label="Length of a beat" min={LIMITS.beat[0]} max={LIMITS.beat[1]} step={1} value={s.beat}
            hint={`Model time. Womersley number ${womersley(s).toFixed(1)}.`} onChange={(beat) => restart({ beat })} />}
          <p className="hint">Changing the artery or the flow starts a new run.</p>
        </section>
      </aside>

      <section className="stage" aria-label="Artery">
        <div className="toolbar">
          <Segmented label="Show the flow as" value={lines} options={LINES} onChange={setLines} />
          <Segmented label="Zoom" value={zoom} options={ZOOMS} onChange={setZoom} />
        </div>
        <SimCanvas label={`Artery cut lengthwise, coloured by speed, with wall force and pressure below. Top speed ${fixed(last?.topSpeed, 1)} times the healthy average`}
          subscribe={client.subscribe} draw={(ctx, w, h, dpr) => {
            if (!client.frame) return;
            particles.follow(client.frame);
            drawFlow(ctx, w, h, dpr, client.frame, s, zoom, lines, particles);
          }} />
        <div className="tools">
          <ColorBar label="Speed" low="0" high={String(top)} stops={gradient('mako')} />
          <p className="hint">Speed 1 is the average in the healthy artery. Blood flows left to right. <span className="back-key">Amber hatching</span> marks blood running backwards.</p>
        </div>
        {view.error && <div className="banner fatal" role="alert"><p>{view.error}</p></div>}
        <RunControls client={client} view={view} end={DURATION} speeds={[0.5, 1, 2, 4]} />
      </section>

      <aside className="panel right" aria-label="Measurements">
        <dl className="readouts">
          <div><dt title="Flow through the artery now, compared with its average">Flow</dt><dd>{times(last?.flow)}</dd></div>
          <div><dt title="Fastest blood anywhere, compared with the average speed in the healthy artery">Top speed</dt><dd>{times(last?.topSpeed)}</dd></div>
          <div><dt title="Pressure lost between 2 and 16 radii along the artery, compared with a healthy artery at average flow">Pressure loss</dt><dd>{times(last?.pressureDrop)}</dd></div>
          <div><dt title="Largest rubbing force on the wall, compared with a healthy artery at average flow">Wall force</dt><dd>{times(last?.wallForce)}</dd></div>
          <div><dt title="Length of wall along which blood runs backwards, in radii">Backward zone</dt><dd>{fixed(last?.reversed, 1)}</dd></div>
          <div><dt title="Cross-section at the narrowest point, compared with the healthy artery">Area left</dt><dd>{percent((1 - s.narrowing) ** 2)}</dd></div>
        </dl>
        <section className="plot">
          <header><h2>Flow and top speed</h2>
            <ul className="legend"><li><i style={{ background: GREEN }} />flow</li><li><i style={{ background: BLUE }} />top speed</li></ul></header>
          <div className="chart-box tall"><TraceChart {...chart} ariaLabel="Flow and top speed against model time" yRange={[0, Math.ceil(top) + 0.5]} yLabel="times average"
            series={[{ label: 'Flow', color: GREEN }, { label: 'Top speed', color: BLUE }]}
            getData={() => [column((x) => x.time), column((x) => x.flow), column((x) => x.topSpeed)]} /></div>
          <p className="caption">The same blood has to pass through a smaller gap, so it must go faster.</p>
        </section>
        <section className="plot">
          <header><h2>Pressure loss</h2></header>
          <div className="chart-box tall"><TraceChart {...chart} ariaLabel="Pressure loss compared with a healthy artery against model time" yRange={s.pulse > 0 ? [-10, 35] : [0, 12]} yLabel="times healthy" xLabel="model time"
            series={[{ label: 'Pressure loss', color: ORANGE }]} getData={() => [column((x) => x.time), column((x) => x.pressureDrop)]} /></div>
          <p className="caption">{s.pulse > 0 ? 'Pressure also has to speed the blood up and slow it down, so it can briefly push backwards.' : 'What it costs to push the same flow through. 1 is a healthy artery. The first moments show the flow settling in.'}</p>
        </section>
      </aside>
    </div>
  );
}
