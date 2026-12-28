import { readFileSync, writeFileSync } from 'node:fs';

export const loadResults = (path: string) => JSON.parse(readFileSync(new URL(`../../results/${path}.json`, import.meta.url), 'utf8'));
export const table = (head: string[], rows: (string | number)[][]) =>
  [`| ${head.join(' | ')} |`, `|${head.map(() => '---').join('|')}|`, ...rows.map((r) => `| ${r.join(' | ')} |`)].join('\n');
export const fixed = (x: number | null, d = 4) => (x === null ? '–' : x.toFixed(d));
export const exponent = (x: number) => (x === 0 ? '0' : x.toExponential(2));
export const percent = (x: number, d = 2) => `${(100 * x).toFixed(d)}%`;
export const writeDoc = (path: string, text: string) => {
  writeFileSync(new URL(`../../docs/${path}.md`, import.meta.url), text);
  console.log(`docs/${path}.md`);
};
