import type { RunState, SimCommand, SimReply } from './simWorker.ts';

export interface SimView { state: RunState; time: number; rate: number; speed: number | null; error: string | null }

export class SimClient<S, Frame, Sample> {
  frame: Frame | null = null;
  samples: Sample[] = [];
  settings: S;
  private view: SimView;
  private readonly worker: Worker;
  private run = 0;
  private autoRun = false;
  private resume = false;
  private readonly subscribers = new Set<() => void>();

  constructor(worker: Worker, settings: S, speed: number | null) {
    this.worker = worker;
    this.settings = settings;
    this.view = { state: 'loading', time: 0, rate: 0, speed, error: null };
    worker.onmessage = ({ data }: MessageEvent<SimReply<Frame, Sample>>) => this.receive(data);
    worker.onerror = (e) => this.set({ state: 'error', error: `The simulation could not start. ${e.message ?? ''}` });
    document.addEventListener('visibilitychange', this.onVisibility);
    this.send({ type: 'speed', value: speed });
  }

  subscribe = (f: () => void) => { this.subscribers.add(f); return () => void this.subscribers.delete(f); };
  getView = () => this.view;

  private onVisibility = () => {
    if (document.hidden) { this.resume = this.view.state === 'running'; this.pause(); }
    else if (this.resume) { this.resume = false; this.play(); }
  };
  private set(p: Partial<SimView>) { this.view = { ...this.view, ...p }; this.subscribers.forEach((f) => f()); }
  private send(c: SimCommand<S>) { this.worker.postMessage(c); }

  private receive(d: SimReply<Frame, Sample>) {
    if (d.run !== this.run) return;
    for (const s of d.samples) this.samples.push(s);
    if (d.frame) this.frame = d.frame;
    this.set({ state: d.state, time: d.time, rate: d.rate, error: d.error });
    if (this.autoRun && d.state === 'paused') { this.autoRun = false; this.play(); }
  }

  start(settings: S, autoRun: boolean) {
    this.settings = settings;
    this.samples = [];
    this.autoRun = autoRun;
    this.send({ type: 'init', run: ++this.run, settings });
    this.set({ state: 'loading', time: 0, rate: 0, error: null });
  }
  change(settings: S) { this.settings = settings; this.send({ type: 'change', settings }); this.set({}); }
  play() { this.send({ type: 'run' }); }
  pause() { this.autoRun = false; this.send({ type: 'pause' }); }
  step() { this.send({ type: 'step' }); }
  setSpeed(value: number | null) { this.send({ type: 'speed', value }); this.set({ speed: value }); }
}

export const wantsMotion = () => !matchMedia('(prefers-reduced-motion: reduce)').matches;
