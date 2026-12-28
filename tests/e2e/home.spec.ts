import { expect, test } from './helpers.ts';

test('the home page leads to each simulation', async ({ page }) => {
  await page.goto('/');
  for (const [name, hash] of [['Electricity', 'electricity'], ['Contraction', 'contraction'], ['Blood flow', 'blood-flow']]) {
    await page.locator('.cards').getByRole('link', { name: new RegExp(name) }).click();
    await expect(page).toHaveURL(new RegExp(`#/${hash}$`));
    await expect(page.locator('.sims a[aria-current]')).toHaveText(name);
    await expect(page.locator('h1').first()).toBeAttached();
    await page.locator('.brand').click();
  }
});

test('the home page fits a phone', async ({ browser }) => {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  await page.goto('/');
  await expect(page.locator('.cards li')).toHaveCount(3);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  await page.close();
});
