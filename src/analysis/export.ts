/** Serialisation of experiment recipes, traces and maps. */
import type { ExperimentConfig, RunEvent, Stimulus } from '../simulation/types.ts';
import { ConfigError, findProblems } from '../simulation/validate.ts';
import { makeGrid, cellX, cellY } from '../simulation/grid.ts';

/** An experiment recipe: enough to repeat a run from t = 0. Not a state checkpoint. */
export function exportConfig(c: ExperimentConfig): string {
  return JSON.stringify(c, null, 2) + '\n';
}

export function parseConfig(text: string): ExperimentConfig {
  let data: unknown;
  try { data = JSON.parse(text); } catch { throw new ConfigError(['The file is not valid JSON.']); }
  const problems = findProblems(data);
  if (problems.length) throw new ConfigError(problems);
  return data as ExperimentConfig;
}

/** Recipe including stimuli that were added interactively. */
export function recipeOf(c: ExperimentConfig, added: Stimulus[]): ExperimentConfig {
  return { ...structuredClone(c), stimuli: [...structuredClone(c.stimuli), ...structuredClone(added)] };
}

const num = (x: number): string => (Number.isFinite(x) ? String(+x.toPrecision(10)) : '');

/** Missing values are empty fields. Column names carry the unit. */
export function tracesCsv(columns: ArrayLike<number>[], probes: string[]): string {
  const keep = [0, 1, 2];
  const names = ['time_model_units', 'virtual_lead_arbitrary_units', 'excited_fraction'];
  probes.forEach((id) => {
    const s = 'ABCD'.indexOf(id);
    keep.push(3 + 2 * s, 4 + 2 * s);
    names.push(`u_${id}_normalized`, `v_${id}_dimensionless`);
  });
  const rows = [names.join(',')];
  for (let r = 0; r < (columns[0]?.length ?? 0); r++) rows.push(keep.map((k) => num(columns[k][r])).join(','));
  return rows.join('\n') + '\n';
}

/** One row per cell. Obstacles have tissue = 0; unactivated cells an empty time. */
export function activationCsv(c: ExperimentConfig, first: ArrayLike<number>, mask: Uint8Array): string {
  const g = makeGrid(c);
  const rows = ['x_model_length,y_model_length,tissue,first_activation_model_time'];
  for (let k = 0; k < g.n; k++)
    rows.push(`${num(cellX(g, k % g.nx))},${num(cellY(g, Math.floor(k / g.nx)))},${mask[k]},${num(first[k])}`);
  return rows.join('\n') + '\n';
}

export interface RunSummary {
  experiment: string;
  solverVersion: string;
  status: string;
  modelTime: number;
  steps: number;
  dt: number;
  dtLimitedBy: string;
  grid: { nx: number; ny: number; h: number };
  metrics: Record<string, unknown>;
  events: RunEvent[];
}
