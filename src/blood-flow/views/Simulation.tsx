import { useMemo, useState, useSyncExternalStore } from 'react';
import { Choice, NumberField, Readouts } from '../../shared/controls.tsx';
import { fixed, percent } from '../../shared/format.ts';
import { SimCanvas } from '../../shared/SimCanvas.tsx';
import { COLD, HOT, INK } from '../../shared/theme.ts';
import { TraceChart } from '../../shared/TraceChart.tsx';
import { Cells, ExperimentPicker, Playback, transportFor, Workspace } from '../../shared/Workspace.tsx';
import type { Client } from '../BloodFlow.tsx';
import type { Sample } from '../model/engine.ts';
import { DURATION, EXPERIMENTS, LIMITS, womersley, type FlowSettings } from '../model/experiments.ts';
import { drawFlow, type Lines, type Zoom } from '../rendering/draw.ts';
import { speedRange } from '../rendering/field.ts';
import { Particles } from '../rendering/particles.ts';

const LINES: [Lines, string][] = [['particles', 'Particles'], ['streamlines', 'Streamlines']];
const ZOOMS: [Zoom, string][] = [['close', 'Close up'], ['whole', 'Whole artery']];
const times = (x: number | undefined) => (x === undefined ? '–' : `${fixed(x, 1)} ×`);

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
    <Workspace title={`Blood flow: ${experiment.name}`} transport={transportFor(client, view, DURATION)}
      alert={view.error && <div className="banner fatal" role="alert"><p>{view.error}</p></div>}
      experiment={<ExperimentPicker value={s.experiment} options={EXPERIMENTS.map((e) => [e.id, e.name, e.summary] as const)} summary={experiment.summary}
        onChange={(id) => restart(EXPERIMENTS.find((e) => e.id === id)!.settings)} />}
      fields={<>
        <NumberField label="Narrowing" unit="%" min={100 * LIMITS.narrowing[0]} max={100 * LIMITS.narrowing[1]} step={5} value={Math.round(100 * s.narrowing)}
          hint="Share of the width that is lost." onChange={(v) => restart({ narrowing: v / 100 })} />
        <NumberField label="Length" unit="R" min={LIMITS.length[0]} max={LIMITS.length[1]} step={0.5} value={s.length}
          hint="Length of the narrowing, in radii of the healthy artery." onChange={(length) => restart({ length })} />
        <NumberField label="Reynolds number" min={LIMITS.reynolds[0]} max={LIMITS.reynolds[1]} step={10} value={s.reynolds}
          hint="How strongly blood keeps going compared with how strongly it sticks. Higher is faster or thinner blood." onChange={(reynolds) => restart({ reynolds })} />
        <NumberField label="Pulse" min={LIMITS.pulse[0]} max={LIMITS.pulse[1]} step={0.1} value={s.pulse}
          hint="How far the flow rises and falls around its average. 0 is steady." onChange={(pulse) => restart({ pulse })} />
        {s.pulse > 0 && <NumberField label="Beat length" min={LIMITS.beat[0]} max={LIMITS.beat[1]} step={1} value={s.beat}
          hint={`Model time. Womersley number ${womersley(s).toFixed(1)}.`} onChange={(beat) => restart({ beat })} />}
      </>}
      explore={<>
        <Cells title="Explore further">
          <Choice label="Follow the flow with" value={lines} options={LINES} onChange={setLines} />
          <Choice label="Zoom" value={zoom} options={ZOOMS} onChange={setZoom} />
          <section><h3>Blood</h3><Readouts items={[
            ['Flow', times(last?.flow), 'Flow through the artery now, compared with its average'],
            ['Top speed', times(last?.topSpeed), 'Fastest blood anywhere, compared with the average speed in the healthy artery'],
            ['Pressure loss', times(last?.pressureDrop), 'Pressure lost between 2 and 16 radii along the artery, compared with a healthy artery at average flow'],
          ]} /></section>
          <section><h3>Wall</h3><Readouts items={[
            ['Wall force', times(last?.wallForce), 'Largest rubbing force on the wall, compared with a healthy artery at average flow'],
            ['Backward zone', `${fixed(last?.reversed, 1)} R`, 'Length of wall along which blood runs backwards'],
            ['Area left', percent((1 - s.narrowing) ** 2), 'Cross-section at the narrowest point, compared with the healthy artery'],
          ]} /></section>
          <Playback client={client} view={view} speeds={[0.5, 1, 2, 4]} />
        </Cells>
        <Cells title="Over time">
          <section className="plot">
            <header><h2>Flow and top speed</h2>
              <ul className="legend"><li><i style={{ background: COLD }} />flow</li><li><i style={{ background: HOT }} />top speed</li></ul></header>
            <div className="chart-box"><TraceChart {...chart} ariaLabel="Flow and top speed against model time" yRange={[0, Math.ceil(top) + 0.5]}
              series={[{ label: 'Flow', color: COLD }, { label: 'Top speed', color: HOT }]}
              getData={() => [column((x) => x.time), column((x) => x.flow), column((x) => x.topSpeed)]} /></div>
          </section>
          <section className="plot">
            <header><h2>Pressure loss</h2></header>
            <div className="chart-box"><TraceChart {...chart} ariaLabel="Pressure loss compared with a healthy artery against model time" yRange={s.pulse > 0 ? [-10, 35] : [0, 12]} xLabel="model time"
              series={[{ label: 'Pressure loss', color: INK }]} getData={() => [column((x) => x.time), column((x) => x.pressureDrop)]} /></div>
            <p className="hint">{s.pulse > 0 ? 'Pressure also has to speed the blood up and slow it down, so it can briefly push backwards.' : '1 is a healthy artery. The first moments show the flow settling in.'}</p>
          </section>
        </Cells>
      </>}>
      <SimCanvas label={`Artery cut lengthwise with speed profiles, coloured by speed, with wall shear stress and pressure below. Top speed ${fixed(last?.topSpeed, 1)} times the healthy average`}
        subscribe={client.subscribe} draw={(ctx, w, h, dpr) => {
          if (!client.frame) return;
          particles.follow(client.frame);
          drawFlow(ctx, w, h, dpr, client.frame, s, zoom, lines, particles);
        }} />
    </Workspace>
  );
}
