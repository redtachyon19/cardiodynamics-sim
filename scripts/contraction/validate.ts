import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { runSections } from '../lib/parallel.ts';
import { againstReference, heldPull, lagError, peakShortening, reference, squeeze, uniformPull } from './studies.ts';

const withOrder = <T extends { error: number }>(rows: T[]) =>
  rows.map((r, i) => ({ ...r, order: i ? Math.log2(rows[i - 1].error / r.error) : null }));
const meshes = (support: 'free' | 'left') => ({
  rows: withOrder([8, 16, 32].map((n) => ({ n, error: againstReference(support, n) }))),
  app: againstReference(support, 24),
  largest: Math.max(...reference[support].points.flatMap((p) => [Math.abs(p[2]), Math.abs(p[3])])),
  referenceUncertainty: reference[support].meshChange,
});

const SECTIONS: Record<string, () => unknown> = {
  mesh48: () => peakShortening(48),
  together: () => squeeze('together'), wave: () => squeeze('wave'), spiral: () => squeeze('spiral'),
  mesh12: () => peakShortening(12), mesh24: () => peakShortening(24),
  uniform: () => [0.25, 0.5, 1, 1.5].flatMap((T) => [0, 30].map((a) => uniformPull(T, a))),
  held: () => [0.25, 0.5, 1, 1.5].map(heldPull),
  free: () => meshes('free'), left: () => meshes('left'),
  lag: () => withOrder([1, 0.5, 0.25].map((dt) => ({ dt, error: lagError(dt) }))),
};

if (process.argv[2]) console.log(JSON.stringify(SECTIONS[process.argv[2]]()));
else {
  const { together, wave, spiral, mesh12, mesh24, mesh48, ...rest } = await runSections(fileURLToPath(import.meta.url), Object.keys(SECTIONS));
  const out = { ...rest, mesh: [[12, mesh12], [24, mesh24], [48, mesh48]].map(([elements, peak]) => ({ elements, peak })), squeeze: [together, wave, spiral] };
  writeFileSync(new URL('../../results/contraction/validation.json', import.meta.url), JSON.stringify(out, null, 1) + '\n');
  console.log(JSON.stringify(out, null, 1));
}
