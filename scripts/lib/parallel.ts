/** Run independent sections of a script as child processes, a few at a time. */
import { spawn } from 'node:child_process';
import { availableParallelism } from 'node:os';

export async function runSections(script: string, names: string[]): Promise<Record<string, unknown>> {
  const queue = [...names];
  const out: Record<string, unknown> = {};
  const worker = async () => {
    for (let name = queue.shift(); name; name = queue.shift()) {
      const t0 = Date.now();
      const text = await new Promise<string>((res, rej) => {
        const p = spawn(process.execPath, [script, name!], { stdio: ['ignore', 'pipe', 'inherit'] });
        let s = '';
        p.stdout.on('data', (d) => (s += d));
        p.on('close', (code) => (code === 0 ? res(s) : rej(new Error(`${name} failed with exit code ${code}`))));
      });
      out[name] = JSON.parse(text);
      console.log(`${name}: done in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
    }
  };
  await Promise.all(Array.from({ length: Math.min(4, availableParallelism()) }, worker));
  return Object.fromEntries(names.map((n) => [n, out[n]]));
}
