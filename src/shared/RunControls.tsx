import type { CSSProperties } from 'react';
import { Icon } from './controls.tsx';
import type { SimClient, SimView } from './simClient.ts';

const PLAY = 'M4 2.5v11l9-5.5z', PAUSE = 'M4 2.5h3v11H4zM9 2.5h3v11H9z';
const STATUS = { loading: 'Preparing', paused: 'Paused', running: 'Running', finished: 'Finished', error: 'Stopped' };

export function RunControls<S, F, T>({ client, view, end, speeds }: { client: SimClient<S, F, T>; view: SimView; end: number; speeds: readonly number[] }) {
  const { state, time } = view;
  const running = state === 'running';
  const again = state === 'finished' || state === 'error';
  return (
    <div className="transport" role="group" aria-label="Run controls">
      <button className="primary play" disabled={state === 'loading'}
        onClick={() => (again ? client.start(client.settings, true) : running ? client.pause() : client.play())}>
        <Icon d={running ? PAUSE : PLAY} />{running ? 'Pause' : again ? 'Run again' : time > 0 ? 'Resume' : 'Run'}
      </button>
      <button disabled={state !== 'paused'} onClick={() => client.step()}>Step</button>
      <button onClick={() => client.start(client.settings, false)}>Reset</button>
      <progress className="elapsed" value={time} max={end} aria-label="Elapsed model time" style={{ '--f': `${(100 * time) / end}%` } as CSSProperties} />
      <output className="clock"><b>{time.toFixed(1)}</b> / {end}</output>
      <label className="speed"><span className="sr">Playback speed, model time per second</span>
        <select value={view.speed === null ? 'max' : String(view.speed)} title="Model time per second"
          onChange={(e) => client.setSpeed(e.target.value === 'max' ? null : Number(e.target.value))}>
          {speeds.map((v) => <option key={v} value={v}>{v}×</option>)}
          <option value="max">Max</option>
        </select>
      </label>
      <p className={`status ${state}`} role="status">{STATUS[state]}</p>
    </div>
  );
}
