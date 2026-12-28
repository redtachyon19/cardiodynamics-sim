import { drawnFraction, expect, more, reading, test, type Page } from './helpers.ts';

const time = async (p: Page) => Number(await p.locator('.transport .clock b').innerText());
const button = (p: Page, name: string) => p.locator('.lab').getByRole('button', { name, exact: true });
const readout = async (p: Page, name: string) => Number.parseFloat(await reading(p, name).innerText());

test('runs, draws the artery, pauses, steps and resets', async ({ page }) => {
  await page.goto('/#/blood-flow');
  await more(page);
  await expect.poll(() => time(page)).toBeGreaterThan(1);
  await button(page, 'Pause').click();
  await expect(page.locator('.status')).toHaveText('Paused');
  const t = await time(page);
  expect(await readout(page, 'Top speed')).toBeGreaterThan(3);
  expect(await drawnFraction(page, await page.locator('.sim-canvas').screenshot())).toBeGreaterThan(0.1);
  for (let k = 0; k < 3; k++) await button(page, 'Step').click();
  await expect.poll(() => time(page)).toBeGreaterThan(t);
  await button(page, 'Reset').click();
  await expect.poll(() => time(page)).toBe(0);
});

test('narrowing the artery costs pressure', async ({ page }) => {
  await page.goto('/#/blood-flow/simulation/healthy');
  await more(page);
  await expect.poll(() => time(page)).toBeGreaterThan(1);
  expect(await readout(page, 'Pressure loss')).toBeCloseTo(1, 1);
  await page.getByRole('spinbutton', { name: 'Narrowing, exact value' }).fill('40');
  await page.keyboard.press('Enter');
  await page.locator('.speed select').selectOption('max');
  await expect.poll(() => time(page)).toBeGreaterThan(6);
  expect(await readout(page, 'Pressure loss')).toBeGreaterThan(2);
  expect(await readout(page, 'Area left')).toBe(36);
});

test('pulsing flow, streamlines and the whole artery', async ({ page }) => {
  await page.goto('/#/blood-flow');
  await page.getByLabel('Experiment').selectOption({ label: 'Pulsing flow' });
  await more(page);
  await expect(page.getByRole('spinbutton', { name: 'Beat length, exact value' })).toBeVisible();
  await page.getByRole('radio', { name: 'Streamlines' }).click();
  await page.getByRole('radio', { name: 'Whole artery' }).click();
  await expect.poll(() => time(page)).toBeGreaterThan(1);
  expect(await readout(page, 'Flow')).toBeGreaterThan(1);
  await expect(page.locator('.banner')).toHaveCount(0);
});

test('methods and phone layout', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  for (const p of ['methods', 'simulation']) {
    await page.goto(`/#/blood-flow/${p}`);
    await expect(page.locator(p === 'methods' ? '.katex' : '.sim-canvas canvas').first()).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  }
});
