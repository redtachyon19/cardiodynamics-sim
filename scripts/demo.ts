import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from '@playwright/test';

const base = process.env.URL ?? 'http://localhost:4173';
const FPS = 12;
const SCENES = [
  { name: 'electricity', hash: 'electricity/tissue/spiral', from: 120, every: 1, frames: 52, step: 'Forward 1.0' },
  { name: 'contraction', hash: 'contraction/simulation/wave', from: 66, every: 1.5, frames: 40, step: 'One step' },
  { name: 'blood-flow', hash: 'blood-flow/simulation/pulsing', from: 40, every: 0.5, frames: 40, step: 'One step' },
];

const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
await Promise.all(SCENES.map(async ({ name, hash, from, every, frames, step }) => {
  const folder = mkdtempSync(join(tmpdir(), 'demo-'));
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  await page.goto(`${base}/#/${hash}`);
  const controls = page.locator('.transport');
  const time = async () => Number.parseFloat(await controls.locator('.clock b').innerText());
  await page.locator('.status', { hasText: 'Running' }).waitFor();
  await page.getByRole('combobox', { name: 'Speed' }).click();
  await page.getByRole('option', { name: 'Max' }).click();
  await page.evaluate(() => scrollTo(0, 0));
  while (await time() < from) await page.waitForTimeout(20);
  await controls.getByRole('button', { name: 'Pause' }).click();
  await page.locator('.status', { hasText: 'Paused' }).waitFor();
  const button = await page.locator('.explore').first().getByRole('button', { name: step, exact: true }).elementHandle();
  const start = await time();
  const { y, height } = (await page.locator('.screen').boundingBox())!;
  for (let k = 0; k < frames; k++) {
    while (await time() < start + k * every - 1e-6) {
      await button!.evaluate((b) => (b as HTMLButtonElement).click());
      await page.waitForTimeout(15);
    }
    await page.waitForTimeout(60);
    await page.screenshot({ path: join(folder, `${String(k).padStart(3, '0')}.png`), clip: { x: 0, y: 0, width: 1280, height: Math.round(y + height) } });
  }
  const path = `docs/images/${name}.gif`;
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', String(FPS), '-i', join(folder, '%03d.png'),
    '-vf', 'scale=960:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=160[p];[b][p]paletteuse=dither=none:diff_mode=rectangle', new URL(`../${path}`, import.meta.url).pathname]);
  rmSync(folder, { recursive: true });
  console.log(path);
}));
await browser.close();
