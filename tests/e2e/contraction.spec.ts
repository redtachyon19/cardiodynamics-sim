import { drawnFraction, expect, test, type Page } from './helpers.ts';

const time = async (p: Page) => Number(await p.locator('.transport .clock b').innerText());
const button = (p: Page, name: string) => p.locator('.transport').getByRole('button', { name, exact: true });
const readout = (p: Page, name: string) => p.locator('.readouts div', { hasText: name }).locator('dd');

test('runs, draws the sheet, pauses and resets', async ({ page }) => {
  await page.goto('/#/contraction');
  await expect.poll(() => time(page)).toBeGreaterThan(4);
  await button(page, 'Pause').click();
  await expect(page.locator('.status')).toHaveText('Paused');
  const t = await time(page);
  expect(Number.parseFloat(await readout(page, 'Shortening').innerText())).toBeGreaterThan(0.3);
  expect(await drawnFraction(page, await page.locator('.sim-canvas').screenshot())).toBeGreaterThan(0.3);
  await button(page, 'Step').click();
  await expect.poll(() => time(page)).toBeGreaterThan(t);
  await button(page, 'Reset').click();
  await expect.poll(() => time(page)).toBe(0);
  await expect(readout(page, 'Shortening')).toHaveText('0.0%');
});

test('held at both ends it pulls instead of shortening', async ({ page }) => {
  await page.goto('/#/contraction/simulation/together');
  await expect(readout(page, 'Pull on ends')).toHaveText('–');
  await page.getByRole('radio', { name: 'Both ends' }).click();
  await expect.poll(() => time(page)).toBeGreaterThan(10);
  await button(page, 'Pause').click();
  await expect(readout(page, 'Shortening')).toHaveText(/^-?0\.0%$/);
  await expect(readout(page, 'Pull on ends')).toHaveText(await readout(page, 'Average pull').innerText());
});

test('strength changes at once, without a restart', async ({ page }) => {
  await page.goto('/#/contraction/simulation/together');
  await expect.poll(() => time(page)).toBeGreaterThan(3);
  await page.getByRole('spinbutton', { name: 'Pulling strength, exact value' }).fill('0');
  const t = await time(page);
  await expect.poll(() => time(page)).toBeGreaterThan(t + 1);
  await page.getByRole('radio', { name: 'Fibre length' }).click();
  await expect(page.getByRole('img', { name: /coloured by fibre length/ })).toBeVisible();
});

test('methods and phone layout', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  for (const p of ['methods', 'simulation']) {
    await page.goto(`/#/contraction/${p}`);
    await expect(page.locator(p === 'methods' ? '.katex' : '.sim-canvas canvas').first()).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  }
});
