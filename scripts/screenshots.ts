import { mkdirSync } from 'node:fs';
import { chromium, type Page } from '@playwright/test';

const base = process.env.URL ?? 'http://localhost:4173';
const only = process.argv[2] ?? '';
const clock = async (p: Page) => Number(await p.locator('.transport .clock b').innerText());
const until = async (p: Page, t: number) => { while (await clock(p) < t) await p.waitForTimeout(60); };
const run = async (p: Page, t: number) => {
  await p.getByRole('combobox', { name: 'Speed' }).click();
  await p.getByRole('option', { name: 'Max' }).click();
  await until(p, t);
  await p.locator('.transport').getByRole('button', { name: 'Pause' }).click();
  await p.evaluate(() => scrollTo(0, 0));
};

const SHOTS: Record<string, [string, (p: Page) => Promise<unknown>]> = {
  'electricity/images/tissue': ['electricity/tissue/spiral', (p) => run(p, 100)],
  'electricity/images/obstacle': ['electricity/tissue/obstacle', (p) => run(p, 21)],
  'electricity/images/surface': ['electricity/tissue/spiral', async (p) => { await run(p, 90); await p.getByRole('radio', { name: '3D' }).click(); }],
  'electricity/images/single-cell': ['electricity/cell', (p) => p.locator('.verdict').waitFor()],
  'electricity/images/compare': ['electricity/compare', async (p) => { while (!(await p.locator('.compare-head .clock').innerText()).includes('80.0')) await p.waitForTimeout(100); }],
  'contraction/images/wave': ['contraction/simulation/wave', (p) => run(p, 140)],
  'contraction/images/spiral': ['contraction/simulation/spiral', (p) => run(p, 205)],
  'blood-flow/images/severe': ['blood-flow/simulation/severe', (p) => run(p, 30)],
  'blood-flow/images/streamlines': ['blood-flow/simulation/severe', async (p) => { await run(p, 30); await p.getByRole('radio', { name: 'Streamlines' }).click(); await p.evaluate(() => scrollTo(0, 0)); }],
};

const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
await Promise.all(Object.entries(SHOTS).filter(([name]) => name.includes(only)).map(async ([name, [hash, act]]) => {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1.5 });
  await page.goto(`${base}/#/${hash}`);
  await act(page);
  await page.waitForTimeout(500);
  const path = new URL(`../docs/${name}.png`, import.meta.url).pathname;
  mkdirSync(path.replace(/[^/]+$/, ''), { recursive: true });
  await page.screenshot({ path });
  console.log(`docs/${name}.png`);
}));
await browser.close();
