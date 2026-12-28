import { expect, test } from './helpers.ts';

test('the home page leads to each simulation', async ({ page }) => {
  await page.goto('/');
  for (const [name, hash, experiment] of [['Electricity', 'electricity/tissue/spiral', 'Spiral reentry'], ['Contraction', 'contraction/simulation/wave', 'Wave from the left'], ['Blood flow', 'blood-flow/simulation/severe', 'Severe narrowing']]) {
    await page.locator('.cards').getByRole('link', { name: new RegExp(name) }).click();
    await expect(page).toHaveURL(new RegExp(`#/${hash}$`));
    await expect(page.locator('.sims a[aria-current]')).toHaveText(name);
    await expect(page.getByLabel('Experiment').locator('option:checked')).toHaveText(experiment);
    await page.locator('.brand').click();
  }
});

test('a home page picture opens its experiment on every visit', async ({ page }) => {
  await page.goto('/#/electricity');
  await expect(page.getByLabel('Experiment').locator('option:checked')).toHaveText('Planar wave');
  await page.locator('.brand').click();
  await page.locator('.cards').getByRole('link', { name: /Electricity/ }).click();
  await expect(page.getByLabel('Experiment').locator('option:checked')).toHaveText('Spiral reentry');
});

test('the home page fits a phone', async ({ browser }) => {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  await page.goto('/');
  await expect(page.locator('.cards li')).toHaveCount(3);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  await page.close();
});

test('switching tabs while a simulation runs causes no errors', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/#/contraction');
  for (const name of ['Blood flow', 'Contraction', 'Electricity', 'Blood flow', 'Contraction', 'Electricity']) {
    await expect(async () => {
      const start = page.locator('.transport').getByRole('button', { name: /^(Run|Resume)$/ });
      if (await start.isVisible()) await start.click({ timeout: 500 });
      await expect(page.locator('.transport .status')).toHaveText('Running', { timeout: 1000 });
    }).toPass({ timeout: 20_000 });
    await page.waitForTimeout(400);
    await page.locator('.sims').getByRole('link', { name }).click();
    await expect(page.locator('.sims a[aria-current]')).toHaveText(name);
  }
  expect(errors).toEqual([]);
});
