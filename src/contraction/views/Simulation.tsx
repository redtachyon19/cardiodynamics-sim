import { useState, useSyncExternalStore } from 'react';
import { gradient } from '../../shared/colorMaps.ts';
import { Choice, NumberField, Pick, Reading, Readouts } from '../../shared/controls.tsx';
import { fixed, percent } from '../../shared/format.ts';
import { ColorBar, SimCanvas } from '../../shared/SimCanvas.tsx';
import { HOT, INK_2 } from '../../shared/theme.ts';
import { TraceChart } from '../../shared/TraceChart.tsx';
import { ExperimentPicker, StepAndSpeed, transportFor, Workspace } from '../../shared/Workspace.tsx';
import type { Client } from '../Contraction.tsx';
import { swing, type Sample } from '../model/engine.ts';
import { BEAT_PERIOD, DURATION, EXPERIMENTS, LIMITS, type ContractionSettings, type ExperimentId } from '../model/experiments.ts';
import type { Support } from '../model/sheet.ts';
import { drawSheet, paintFor, type Shown } from '../rendering/draw.ts';

const SHOWN: [Shown, string, string][] = [
  ['signal', 'Signal', 'The electrical wave that switches the muscle on.'],
  ['tension', 'Pull', 'How hard the fibres pull, relative to the stiffness of the sheet.'],
  ['stretch', 'Fibre length', 'Relative to rest. Red is shortened, blue is stretched.'],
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
  const beat = depth === null ? [] : client.samples.filter((x) => x.time >= last!.time - BEAT_PERIOD).map((x) => 100 * x.shortening);
  const column = (f: (x: Sample) => number) => client.samples.map(f);
  const paint = client.frame && paintFor(shown, client.frame, s);
  const [, name, note] = SHOWN.find(([id]) => id === shown)!;
  const squeezed = Math.max(0, ...column((x) => 100 * x.shortening)), pulled = Math.max(0, ...column((x) => Math.max(x.excited, x.tension)));
  const chart = { subscribe: client.subscribe, xRange: [0, DURATION] as [number, number], syncKey: 'contraction', gutter: 92 };

  return (
    <Workspace title={`Contraction: ${experiment.name}`} transport={transportFor(client, view, DURATION)}
      alert={view.error && <div className="banner fatal" role="alert"><p>{view.error}</p></div>}
      experiment={<ExperimentPicker value={s.experiment} options={EXPERIMENTS.map((e) => [e.id, e.name] as const)} summary={experiment.summary}
        onChange={(id) => restart({ experiment: id as ExperimentId })} />}
      fields={<>
        <NumberField label="Pulling strength" min={LIMITS.strength[0]} max={LIMITS.strength[1]} step={0.05} value={s.strength}
          hint="Compared with the stiffness of the sheet. At 0 it stays at rest." onChange={(strength) => live({ strength })} />
        <NumberField label="Delay" min={LIMITS.lag[0]} max={LIMITS.lag[1]} step={0.5} value={s.lag}
          hint="Model time the pull needs to follow the signal." onChange={(lag) => live({ lag })} />
        <NumberField label="Fibre direction" unit="°" min={LIMITS.fibreAngle[0]} max={LIMITS.fibreAngle[1]} step={5} value={s.fibreAngle}
          hint="Muscle shortens along its fibres and widens across them." onChange={(fibreAngle) => live({ fibreAngle })} />
        <Pick label="Held at" value={s.support} options={SUPPORTS} onChange={(support) => restart({ support })} />
        <Reading label="Shortening" value={percent(last?.shortening ?? 0)} note="Average shortening along the fibres right now" />
      </>}
      more={<>
        <StepAndSpeed client={client} view={view} speeds={[2, 4, 8, 16]} />
        <Readouts items={[
          ['Squeeze', depth === null ? '–' : percent(depth), 'Largest minus smallest shortening over the last 60 time units, one beat'],
          ['Thickening', percent(last?.thickening ?? 0), 'Average thickening. The volume of the sheet does not change'],
          ['Excited now', percent(last?.excited ?? 0), 'Share of the sheet that is electrically excited'],
          ['Average pull', fixed(last?.tension, 3), 'Average over the sheet'],
          ['Pull on ends', fixed(last?.pull, 3), 'Force per length on the held ends. Only when both ends are held'],
        ]} />
        <section><p className="hint">Held at both ends, the sheet cannot shorten and pulls on its supports instead. Changing how it is held starts a new run.</p></section>
      </>}>
      <div className="figure">
        <SimCanvas label={`Muscle sheet, coloured by ${name.toLowerCase()}. Average fibre shortening ${percent(last?.shortening ?? 0)}`}
          subscribe={client.subscribe} draw={(ctx, w, h, dpr) => { if (client.frame) drawSheet(ctx, w, h, dpr, client.frame, client.settings, shown); }} />
        <div className="notes">
          <Choice label="Colour shows" value={shown} options={SHOWN.map(([id, l]) => [id, l] as const)} onChange={setShown} />
          <div className="key">
            {paint && <ColorBar low={String(paint.range[0])} high={String(+paint.range[1].toFixed(2))} stops={gradient(paint.map)} />}
            <p className="hint">{note}</p>
          </div>
        </div>
      </div>
      <div className="charts">
        <section className="plot">
          <header><h2>Shortening of the fibres</h2><p className="hint">percent, average over the sheet</p></header>
          <div className="chart-box"><TraceChart {...chart} ariaLabel="Average fibre shortening against model time" yRange={squeezed < 9.5 ? [-1, 10] : [-2, 26]}
            swing={depth === null ? null : { lo: Math.min(...beat), hi: Math.max(...beat), label: percent(depth) }}
            series={[{ label: 'Shortening', color: HOT }]} getData={() => [column((x) => x.time), column((x) => 100 * x.shortening)]} /></div>
        </section>
        <section className="plot">
          <header><h2>Signal and pull</h2>
            <ul className="legend"><li><i style={{ background: INK_2 }} />excited share</li><li><i style={{ background: HOT }} />average pull</li></ul></header>
          <div className="chart-box"><TraceChart {...chart} ariaLabel="Excited share and average pull against model time" yRange={pulled < 0.78 ? [-0.03, 0.8] : [-0.05, 1.45]} xLabel="model time"
            series={[{ label: 'Excited', color: INK_2, width: 1.5 }, { label: 'Pull', color: HOT }]}
            getData={() => [column((x) => x.time), column((x) => x.excited), column((x) => x.tension)]} /></div>
        </section>
      </div>
    </Workspace>
  );
}
