import { useState, useSyncExternalStore } from 'react';
import { gradient } from '../../shared/colorMaps.ts';
import { NumberField, Segmented } from '../../shared/controls.tsx';
import { fixed, percent } from '../../shared/format.ts';
import { RunControls } from '../../shared/RunControls.tsx';
import { ColorBar, SimCanvas } from '../../shared/SimCanvas.tsx';
import { PROBE_COLORS } from '../../shared/theme.ts';
import { TraceChart } from '../../shared/TraceChart.tsx';
import type { Client } from '../Contraction.tsx';
import { swing, type Sample } from '../model/engine.ts';
import { DURATION, EXPERIMENTS, LIMITS, type ContractionSettings } from '../model/experiments.ts';
import type { Support } from '../model/sheet.ts';
import { drawSheet, paintFor, type Shown } from '../rendering/draw.ts';

const [BLUE, ORANGE, GREEN] = PROBE_COLORS;
const SHOWN: [Shown, string, string][] = [
  ['signal', 'Signal', 'The electrical wave that switches the muscle on'],
  ['tension', 'Pull', 'How hard the fibres pull, relative to the stiffness of the sheet'],
  ['stretch', 'Fibre length', 'Length of the fibres relative to rest: below 1 is shortened, above 1 is stretched'],
];
const SUPPORTS: [Support, string][] = [['free', 'Free'], ['left', 'Left edge'], ['ends', 'Both ends']];

export function Simulation({ client }: { client: Client }) {
  const view = useSyncExternalStore(client.subscribe, client.getView);
  const [shown, setShown] = useState<Shown>('signal');
  const s = client.settings;
  const experiment = EXPERIMENTS.find((e) => e.id === s.experiment)!;
  const restart = (p: Partial<ContractionSettings>) => client.start({ ...client.settings, ...p }, true);
  const live = (p: Partial<ContractionSettings>) => client.change({ ...client.settings, ...p });
  const last = client.samples.at(-1);
  const depth = swing(client.samples);
  const column = (f: (x: Sample) => number) => client.samples.map(f);
  const paint = client.frame && paintFor(shown, client.frame, s);
  const chart = { subscribe: client.subscribe, xRange: [0, DURATION] as [number, number], syncKey: 'contraction' };

  return (
    <div className="lab">
      <h1 className="sr">Contraction: {experiment.name}</h1>
      <aside className="panel left" aria-label="Experiment setup">
        <section>
          <h2>Experiment</h2>
          <ul className="presets">
            {EXPERIMENTS.map((e) => (
              <li key={e.id}><button aria-pressed={e.id === s.experiment} onClick={() => restart({ experiment: e.id })}>
                <img src={`./contraction/${e.id}.png`} alt="" width="40" height="40" />
                <span><b>{e.name}</b>{e.id === s.experiment && <small>{e.summary}</small>}</span>
              </button></li>
            ))}
          </ul>
        </section>
        <section>
          <h2>Muscle</h2>
          <NumberField label="Pulling strength" min={LIMITS.strength[0]} max={LIMITS.strength[1]} step={0.05} value={s.strength}
            hint="Compared with the stiffness of the sheet. At 0 it stays at rest." onChange={(strength) => live({ strength })} />
          <NumberField label="Delay" min={LIMITS.lag[0]} max={LIMITS.lag[1]} step={0.5} value={s.lag}
            hint="Model time the pull needs to follow the signal." onChange={(lag) => live({ lag })} />
          <NumberField label="Fibre direction, degrees" min={LIMITS.fibreAngle[0]} max={LIMITS.fibreAngle[1]} step={5} value={s.fibreAngle}
            hint="Muscle shortens along its fibres and widens across them." onChange={(fibreAngle) => live({ fibreAngle })} />
        </section>
        <section>
          <h2>Held at</h2>
          <div className="stack"><Segmented label="Held at" value={s.support} options={SUPPORTS} onChange={(support) => restart({ support })} /></div>
          <p className="hint">Changing this starts a new run. Held at both ends, the sheet cannot shorten and pulls on its supports instead.</p>
        </section>
      </aside>

      <section className="stage" aria-label="Muscle sheet">
        <div className="toolbar"><Segmented label="Colour shows" value={shown} options={SHOWN.map(([id, l]) => [id, l] as const)} onChange={setShown} /></div>
        <SimCanvas label={`Muscle sheet, coloured by ${SHOWN.find(([id]) => id === shown)![1].toLowerCase()}. Average fibre shortening ${percent(last?.shortening ?? 0)}`}
          subscribe={client.subscribe} draw={(ctx, w, h, dpr) => { if (client.frame) drawSheet(ctx, w, h, dpr, client.frame, client.settings, shown); }} />
        <div className="tools">
          {paint && <ColorBar label={SHOWN.find(([id]) => id === shown)![1]} low={String(paint.range[0])} high={String(+paint.range[1].toFixed(2))} stops={gradient(paint.map)} />}
          <p className="hint">{SHOWN.find(([id]) => id === shown)![2]}. Short lines are fibres; the dashed square is the sheet at rest.</p>
        </div>
        {view.error && <div className="banner fatal" role="alert"><p>{view.error}</p></div>}
        <RunControls client={client} view={view} end={DURATION} speeds={[2, 4, 8, 16]} />
      </section>

      <aside className="panel right" aria-label="Measurements">
        <dl className="readouts">
          <div><dt title="Average shortening along the fibres right now">Shortening</dt><dd>{percent(last?.shortening ?? 0)}</dd></div>
          <div><dt title="Largest minus smallest shortening over the last 60 time units, one beat">Squeeze</dt><dd>{depth === null ? '–' : percent(depth)}</dd></div>
          <div><dt title="Average thickening. The volume of the sheet does not change">Thickening</dt><dd>{percent(last?.thickening ?? 0)}</dd></div>
          <div><dt title="Share of the sheet that is electrically excited">Excited now</dt><dd>{percent(last?.excited ?? 0)}</dd></div>
          <div><dt title="Average over the sheet">Average pull</dt><dd>{fixed(last?.tension, 3)}</dd></div>
          <div><dt title="Force per length on the held ends. Only when both ends are held">Pull on ends</dt><dd>{fixed(last?.pull, 3)}</dd></div>
        </dl>
        <section className="plot">
          <header><h2>Fibre shortening, percent</h2></header>
          <div className="chart-box tall"><TraceChart {...chart} ariaLabel="Average fibre shortening against model time" yRange={[-2, 26]} yLabel="percent"
            series={[{ label: 'Shortening', color: BLUE }]} getData={() => [column((x) => x.time), column((x) => 100 * x.shortening)]} /></div>
          <p className="caption">A useful squeeze goes up and comes back down. “Squeeze” is the size of that swing over the last beat.</p>
        </section>
        <section className="plot">
          <header><h2>Signal and pull</h2>
            <ul className="legend"><li><i style={{ background: GREEN }} />excited share</li><li><i style={{ background: ORANGE }} />average pull</li></ul></header>
          <div className="chart-box tall"><TraceChart {...chart} ariaLabel="Excited share and average pull against model time" yRange={[-0.05, 1.45]} yLabel="value" xLabel="model time"
            series={[{ label: 'Excited', color: GREEN }, { label: 'Pull', color: ORANGE }]}
            getData={() => [column((x) => x.time), column((x) => x.excited), column((x) => x.tension)]} /></div>
          <p className="caption">The pull follows the signal after a delay.</p>
        </section>
      </aside>
    </div>
  );
}
