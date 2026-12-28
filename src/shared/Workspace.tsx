import { type CSSProperties, type ReactNode } from 'react';
import { Select, type Option } from './Select.tsx';
import type { SimClient, SimView } from './simClient.ts';

export interface Transport {
  action: string;
  status: string;
  disabled: boolean;
  time: number;
  end: number;
  toggle: () => void;
  reset: () => void;
}

export function Workspace({ title, experiment, fields, transport: t, timeline, alert, explore, children }: {
  title: string; experiment: ReactNode; fields: ReactNode; transport: Transport; timeline?: ReactNode; alert?: ReactNode; explore: ReactNode; children: ReactNode;
}) {
  return (
    <div className="lab">
      <h1 className="sr">{title}</h1>
      <div className="screen">
        <div className="controls">
          {timeline ?? <progress className="elapsed" value={t.time} max={t.end} aria-label="Elapsed model time" style={{ '--f': `${(100 * t.time) / t.end}%` } as CSSProperties} />}
          <div className="block">
            {experiment}
            <div className="fields">{fields}</div>
            <div className="transport" role="group" aria-label="Run controls">
              <div className="field"><span>Time</span><output className="clock"><b>{t.time.toFixed(1)}</b> / {t.end.toFixed(0)}</output></div>
              <p className="status sr" role="status">{t.status}</p>
              <button className="primary" disabled={t.disabled} onClick={t.toggle}>{t.action}</button>
              <button onClick={t.reset}>Reset</button>
            </div>
          </div>
        </div>
        <div className="stage">{children}</div>
      </div>
      {explore}
      <div className="alerts">{alert}</div>
    </div>
  );
}

export function Cells({ title, children }: { title: string; children: ReactNode }) {
  return <section className="explore"><h2>{title}</h2><div className="cells">{children}</div></section>;
}

export function ExperimentPicker({ value, options, summary, onChange }: {
  value: string; options: readonly Option<string>[]; summary: string; onChange: (id: string) => void;
}) {
  return <div className="experiment"><Select label="Experiment" value={value} options={options} onChange={onChange} /><p>{summary}</p></div>;
}

export function SpeedPick({ value, speeds, onChange }: { value: number | null; speeds: readonly number[]; onChange: (v: number | null) => void }) {
  return (
    <div className="speed" title="Model time per second"><span>Speed</span>
      <Select label="Speed" value={value === null ? 'max' : String(value)} options={[...speeds.map((v) => [String(v), `${v}×`] as const), ['max', 'Max'] as const]}
        onChange={(v) => onChange(v === 'max' ? null : Number(v))} />
    </div>
  );
}

const STATUS = { loading: 'Preparing', paused: 'Paused', running: 'Running', finished: 'Finished', error: 'Stopped' };

export function transportFor<S, F, T>(client: SimClient<S, F, T>, { state, time }: SimView, end: number): Transport {
  const again = state === 'finished' || state === 'error';
  return {
    action: state === 'running' ? 'Pause' : again ? 'Run again' : time > 0 ? 'Resume' : 'Run',
    status: STATUS[state], disabled: state === 'loading', time, end,
    toggle: () => (again ? client.start(client.settings, true) : state === 'running' ? client.pause() : client.play()),
    reset: () => client.start(client.settings, false),
  };
}

export function Playback<S, F, T>({ client, view, speeds }: { client: SimClient<S, F, T>; view: SimView; speeds: readonly number[] }) {
  return (
    <section>
      <h3>Playback</h3>
      <SpeedPick value={view.speed} speeds={speeds} onChange={(v) => client.setSpeed(v)} />
      <button disabled={view.state !== 'paused'} title="Pause first, then move one step at a time" onClick={() => client.step()}>One step</button>
    </section>
  );
}
