export type RunState = 'loading' | 'paused' | 'running' | 'finished' | 'error';

export type SimCommand<S> =
  | { type: 'init'; run: number; settings: S }
  | { type: 'change'; settings: S }
  | { type: 'run' } | { type: 'pause' } | { type: 'step' }
  | { type: 'speed'; value: number | null };

export interface SimReply<Frame, Sample> {
  run: number;
  state: RunState;
  time: number;
  rate: number;
  samples: Sample[];
  frame: Frame | null;
  error: string | null;
}

export interface Simulation<Sample> {
  readonly time: number;
  readonly samples: Sample[];
  advance(): unknown;
}

const BATCH_MS = 14;
const FRAME_MS = 32;

export function serve<S, Frame, Sample, Sim extends Simulation<Sample>>(def: {
  create: (settings: S) => Sim;
  change: (sim: Sim, settings: S) => void;
  frame: (sim: Sim) => { frame: Frame; transfer: Transferable[] };
  end: number;
}): void {
  let sim: Sim | null = null;
  let run = 0, state: RunState = 'loading', speed: number | null = null, error: string | null = null;
  let sent = 0, timer = 0, lastFrame = 0;
  let mark = { wall: 0, time: 0 }, rate = 0, rateMark = { wall: 0, time: 0 };

  const post = () => {
    const f = sim && def.frame(sim);
    const reply: SimReply<Frame, Sample> = {
      run, state, time: sim?.time ?? 0, rate: state === 'running' ? rate : 0,
      samples: sim ? sim.samples.slice(sent) : [], frame: f?.frame ?? null, error,
    };
    sent = sim?.samples.length ?? 0;
    lastFrame = performance.now();
    self.postMessage(reply, { transfer: f?.transfer ?? [] });
  };
  const guard = (f: () => void) => {
    try { f(); } catch (e) {
      state = 'error';
      error = e instanceof Error ? e.message : String(e);
    }
  };
  const rebase = () => {
    mark = { wall: performance.now(), time: sim?.time ?? 0 };
    rateMark = { ...mark };
    rate = 0;
  };
  const tick = () => {
    timer = 0;
    if (state !== 'running' || !sim) return;
    const start = performance.now();
    let advanced = false;
    guard(() => {
      while (sim!.time < def.end - 1e-9 && performance.now() - start < BATCH_MS) {
        if (speed !== null && sim!.time >= mark.time + (speed * (performance.now() - mark.wall)) / 1000) break;
        sim!.advance();
        advanced = true;
      }
    });
    const now = performance.now();
    if (speed !== null && sim.time < mark.time + (speed * (now - mark.wall)) / 1000 - speed / 4) mark = { wall: now, time: sim.time };
    if (now - rateMark.wall > 700) {
      rate = ((sim.time - rateMark.time) * 1000) / (now - rateMark.wall);
      rateMark = { wall: now, time: sim.time };
    }
    if (state === 'running' && sim.time >= def.end - 1e-9) state = 'finished';
    if (state !== 'running' || (advanced && now - lastFrame >= FRAME_MS)) post();
    if (state === 'running') timer = self.setTimeout(tick, advanced ? 0 : 6);
  };

  self.onmessage = ({ data }: MessageEvent<SimCommand<S>>) => {
    if (data.type === 'init') {
      run = data.run; sent = 0; error = null; state = 'paused'; sim = null;
      guard(() => { sim = def.create(data.settings); });
      return post();
    }
    if (data.type === 'speed') { speed = data.value; return rebase(); }
    if (!sim || state === 'error') return;
    if (data.type === 'change') guard(() => def.change(sim!, data.settings));
    else if (data.type === 'run' && state === 'paused') { state = 'running'; rebase(); if (!timer) tick(); }
    else if (data.type === 'pause' && state === 'running') state = 'paused';
    else if (data.type === 'step' && state === 'paused') guard(() => { sim!.advance(); if (sim!.time >= def.end - 1e-9) state = 'finished'; });
    post();
  };
}
