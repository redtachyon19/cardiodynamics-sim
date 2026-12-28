import { useState, type CSSProperties, type ReactNode } from 'react';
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

export function Workspace({ title, experiment, fields, transport: t, timeline, alert, more, children }: {
  title: string; experiment: ReactNode; fields: ReactNode; transport: Transport; timeline?: ReactNode; alert?: ReactNode; more: ReactNode; children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  return (
    <div className={`lab ${open ? 'open' : ''}`}>
      <h1 className="sr">{title}</h1>
      <div className="stage">{children}</div>
      {open && <aside className="drawer" aria-label="More controls">{more}</aside>}
      <div className="controls">
        {alert}
        {timeline ?? <progress className="elapsed" value={t.time} max={t.end} aria-label="Elapsed model time" style={{ '--f': `${(100 * t.time) / t.end}%` } as CSSProperties} />}
        <div className="block">
          {experiment}
          <div className="fields">{fields}</div>
          <div className="transport" role="group" aria-label="Run controls">
            <div className="field reading"><span>Time</span><output className="clock"><b>{t.time.toFixed(1)}</b> / {t.end.toFixed(0)}</output></div>
            <p className="status sr" role="status">{t.status}</p>
            <button className="primary" disabled={t.disabled} onClick={t.toggle}>{t.action}</button>
            <button onClick={t.reset}>Reset</button>
            <button aria-expanded={open} onClick={() => setOpen(!open)}>{open ? 'Less' : 'More'}</button>
          </div>
        </div>
      </div>
    </div>
  );
}

export function ExperimentPicker({ value, options, summary, onChange }: {
  value: string; options: readonly (readonly [string, string])[]; summary: string; onChange: (id: string) => void;
}) {
  return (
    <div className="experiment">
      <select aria-label="Experiment" value={value} onChange={(e) => onChange(e.target.value)}>
        {options.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
      </select>
      <p>{summary}</p>
    </div>
  );
}

export function SpeedPick({ value, speeds, onChange }: { value: number | null; speeds: readonly number[]; onChange: (v: number | null) => void }) {
  return (
    <label className="speed">Speed
      <select value={value === null ? 'max' : String(value)} title="Model time per second" onChange={(e) => onChange(e.target.value === 'max' ? null : Number(e.target.value))}>
        {speeds.map((v) => <option key={v} value={v}>{v}×</option>)}
        <option value="max">Max</option>
      </select>
    </label>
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

export function StepAndSpeed<S, F, T>({ client, view, speeds }: { client: SimClient<S, F, T>; view: SimView; speeds: readonly number[] }) {
  return (
    <section className="row">
      <button disabled={view.state !== 'paused'} onClick={() => client.step()}>Step</button>
      <SpeedPick value={view.speed} speeds={speeds} onChange={(v) => client.setSpeed(v)} />
    </section>
  );
}
