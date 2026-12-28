import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from '@playwright/test';

const base = process.env.URL ?? 'http://localhost:4173';
const output = new URL('../docs/images/demo.gif', import.meta.url).pathname;
const FRAMES = 40, FPS = 12;
const SCENES = [
  { hash: 'electricity/tissue/spiral', from: 120, every: 1, step: '+1.0' },
  { hash: 'contraction/simulation/wave', from: 6, every: 1.5, step: 'Step' },
  { hash: 'blood-flow/simulation/pulsing', from: 40, every: 0.5, step: 'Step' },
];

const folder = mkdtempSync(join(tmpdir(), 'demo-'));
const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
await Promise.all(SCENES.map(async ({ hash, from, every, step }, scene) => {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  await page.goto(`${base}/#/${hash}`);
  const controls = page.locator('.transport');
  const time = async () => Number.parseFloat(await controls.locator('.clock b').innerText());
  await page.locator('.status', { hasText: 'Running' }).waitFor();
  await page.getByRole('button', { name: 'More', exact: true }).click();
  await page.locator('.speed select').first().selectOption('max');
  while (await time() < from) await page.waitForTimeout(20);
  await controls.getByRole('button', { name: 'Pause' }).click();
  await page.locator('.status', { hasText: 'Paused' }).waitFor();
  const button = await page.locator('.drawer').getByRole('button', { name: step, exact: true }).elementHandle();
  await page.locator('.drawer').evaluate((d) => { (d as HTMLElement).style.display = 'none'; d.parentElement!.classList.remove('open'); });
  const start = await time();
  for (let k = 0; k < FRAMES; k++) {
    while (await time() < start + k * every - 1e-6) {
      await button!.evaluate((b) => (b as HTMLButtonElement).click());
      await page.waitForTimeout(15);
    }
    await page.waitForTimeout(60);
    await page.screenshot({ path: join(folder, `${String(scene * FRAMES + k).padStart(3, '0')}.png`) });
  }
}));
await browser.close();
execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', String(FPS), '-i', join(folder, '%03d.png'),
  '-vf', 'scale=960:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=160[p];[b][p]paletteuse=dither=none:diff_mode=rectangle', output]);
rmSync(folder, { recursive: true });
console.log('docs/images/demo.gif');
