import { readFileSync } from 'node:fs';
import { drawnFraction, expect, choose, picked, test, type Page } from './helpers.ts';

const time = async (p: Page) => Number(await p.locator('.transport .clock b').innerText());
const field = (p: Page) => p.getByRole('application', { name: /percent of tissue/ });
const button = (p: Page, name: string | RegExp) => p.locator('.lab').getByRole('button', { name, exact: typeof name === 'string' });

async function at(p: Page, x: number, y: number, L = 51.2) {
  await p.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }));
  await expect.poll(() => p.evaluate(() => scrollY)).toBe(0);
  const b = (await field(p).boundingBox())!;
  const probe = async (fx: number, fy: number) => {
    const px = b.x + b.width * fx, py = b.y + b.height * fy;
    await p.mouse.move(px, py);
    const text = await p.locator('.tip').innerText();
    const [, mx, my] = text.match(/x (\S+)\s+y (\S+)/)!.map(Number);
    return { px, py, mx, my };
  };
  const q = await probe(0.4, 0.4), r = await probe(0.6, 0.6);
  const s = (r.px - q.px) / (r.mx - q.mx);
  expect(Math.abs((r.py - q.py) / (q.my - r.my) - s)).toBeLessThan(0.05);
  expect(L * s).toBeLessThanOrEqual(b.width);
  return { px: q.px + (x - q.mx) * s, py: q.py - (y - q.my) * s };
}

test('starts, pauses, steps and resets without inventing time', async ({ page }) => {
  await page.goto('/#/electricity');
  await expect.poll(() => time(page)).toBeGreaterThan(2);
  await button(page, 'Pause').click();
  await expect(page.locator('.status')).toHaveText('Paused');
  const t = await time(page);
  await page.waitForTimeout(400);
  expect(await time(page)).toBe(t);
  await button(page, 'Forward 1.0').click();
  await expect.poll(() => time(page)).toBeCloseTo(t + 1, 1);
  await button(page, 'Reset').click();
  await expect.poll(() => time(page)).toBe(0);
  await expect(page.locator('.probe-table tbody tr').first()).toContainText('–');
});

test('measures the default planar wave', async ({ page }) => {
  await page.goto('/#/electricity');
  await choose(page, 'Speed', 'Max');
  const speed = page.locator('.readouts div', { hasText: 'Speed' }).locator('dd');
  await expect(speed).toHaveText('1.579', { timeout: 30_000 });
});

test('gives no planar speed across an obstacle', async ({ page }) => {
  await page.goto('/#/electricity/tissue/obstacle');
  await choose(page, 'Speed', 'Max');
  await expect(page.locator('.probe-table tbody tr').nth(1).locator('td').nth(2)).toHaveText(/^2\d\./, { timeout: 30_000 });
  await expect(page.locator('.readouts div', { hasText: 'Speed' }).locator('dd')).toHaveText('–');
});

test('field, tooltip and probes share one coordinate system', async ({ page }) => {
  await page.goto('/#/electricity/tissue/obstacle');
  await expect.poll(() => time(page)).toBeGreaterThan(1);
  await button(page, 'Pause').click();
  const centre = await at(page, 25.6, 25.6);
  await page.mouse.move(centre.px, centre.py);
  await expect(page.locator('.tip')).toContainText('Non-conducting');
  await page.getByRole('radio', { name: 'Add probe', exact: true }).click();
  const c = await at(page, 25.6, 45);
  await page.mouse.click(c.px, c.py);
  const row = page.locator('.probe-table tbody tr', { hasText: 'C' });
  await expect(row.locator('th')).toHaveAttribute('title', /x 25\.\d+, y 4[45]\.?\d*/);
  await page.mouse.click(centre.px, centre.py);
  await expect(page.getByRole('alert')).toContainText('must be placed on tissue');
  await page.getByRole('button', { name: 'Remove probe C' }).click();
  await expect(row).toHaveCount(0);
});

test('dragging a probe moves it', async ({ page }) => {
  await page.goto('/#/electricity');
  await expect.poll(() => time(page)).toBeGreaterThan(0.5);
  await button(page, 'Pause').click();
  const from = await at(page, 12.8, 25.6), to = await at(page, 20, 40);
  await page.mouse.move(from.px, from.py);
  await page.mouse.down();
  await page.mouse.move(to.px, to.py, { steps: 4 });
  await page.mouse.up();
  await expect(page.locator('.probe-table tbody th').first()).toHaveAttribute('title', /x (19\.9|20)\S*, y (39\.9|40)/);
});

test('a click stimulus excites resting tissue', async ({ page }) => {
  await page.goto('/#/electricity');
  await expect.poll(() => time(page)).toBeGreaterThan(1);
  await button(page, 'Pause').click();
  await page.getByRole('radio', { name: 'Stimulate', exact: true }).click();
  const p = await at(page, 40, 12);
  await page.mouse.click(p.px, p.py);
  for (let i = 0; i < 3; i++) await button(page, 'Forward 1.0').click();
  await page.getByRole('radio', { name: 'Inspect', exact: true }).click();
  const again = await at(page, 40, 12);
  await page.mouse.move(again.px + 1, again.py);
  await expect(page.locator('.tip')).toContainText(/First activated/);
});

test('edits apply as a new run; invalid values are refused', async ({ page }) => {
  await page.goto('/#/electricity');
  const D = page.getByRole('spinbutton', { name: 'Coupling, exact value' });
  await D.fill('9');
  await expect(D).toHaveAttribute('aria-invalid', 'true');
  await D.fill('2');
  await page.getByRole('button', { name: 'Apply and run' }).click();
  await expect(page.locator('.readouts div', { hasText: 'Timestep, spacing' }).locator('dd')).toHaveText('0.0040, 0.200');
});

test('drawing an obstacle restarts with that geometry', async ({ page }) => {
  await page.goto('/#/electricity');
  await expect.poll(() => time(page)).toBeGreaterThan(1);
  await page.getByRole('radio', { name: 'Obstacle', exact: true }).click();
  const a = await at(page, 26, 10), b = await at(page, 30, 10);
  await page.mouse.move(a.px, a.py);
  await page.mouse.down();
  await page.mouse.move(b.px, b.py, { steps: 3 });
  await page.mouse.up();
  await expect(page.locator('.regions li')).toContainText('Insulator');
  await page.getByRole('button', { name: /Remove Insulator/ }).click();
  await page.getByRole('button', { name: 'Apply and run' }).click();
  await expect(page.locator('.regions li')).toHaveCount(0);
});

test('fields, 3D surface and stored frames', async ({ page }) => {
  await page.goto('/#/electricity');
  await expect.poll(() => time(page)).toBeGreaterThan(5);
  await button(page, 'Pause').click();
  for (const f of ['Recovery', 'Activation', 'Coupling', 'Excitation']) await page.getByRole('radio', { name: f, exact: true }).click();
  await page.getByRole('radio', { name: '3D', exact: true }).click();
  await page.waitForTimeout(300);
  const surface = await page.getByRole('application', { name: /Height surface/ }).screenshot();
  expect(await drawnFraction(page, surface)).toBeGreaterThan(0.1);
  await page.getByRole('radio', { name: 'Excitation', exact: true }).click();
  const t = await time(page);
  await page.locator('.scrub input').evaluate((el: HTMLInputElement) => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(el, '2');
    el.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await expect(page.locator('.replay-badge')).toContainText(/Stored frame, t = [12]\.\d/);
  await page.getByRole('button', { name: 'Return to latest' }).click();
  expect(await time(page)).toBe(t);
});

test('exports and re-imports', async ({ page }) => {
  await page.goto('/#/electricity/tissue/slow-region');
  await expect.poll(() => time(page)).toBeGreaterThan(2);
  await button(page, 'Pause').click();
  const save = async (name: RegExp) => {
    const [d] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name }).click()]);
    return { name: d.suggestedFilename(), path: (await d.path())! };
  };
  const recipe = await save(/Experiment recipe/);
  const config = JSON.parse(readFileSync(recipe.path, 'utf8'));
  expect(config).toMatchObject({ id: 'slow-region', D: 1, regions: [{ kind: 'coupling', D: 0.2 }] });
  const csv = readFileSync((await save(/traces/)).path, 'utf8').split('\n');
  expect(csv[0]).toBe('time_model_units,virtual_lead_arbitrary_units,excited_fraction,u_A_normalized,v_A_dimensionless,u_B_normalized,v_B_dimensionless');
  expect(csv[1]).toBe('0,0,0,0,0,0,0');
  const map = readFileSync((await save(/Activation map/)).path, 'utf8').split('\n');
  expect(map).toHaveLength(256 * 256 + 2);
  expect(map.at(-2)).toMatch(/^51\.1,51\.1,1,$/);
  expect(readFileSync((await save(/Field image/)).path).subarray(1, 4).toString()).toBe('PNG');
  expect(JSON.parse(readFileSync((await save(/Run summary/)).path, 'utf8'))).toMatchObject({ dt: 0.005, status: 'paused', metrics: { planarVelocityAB: null } });

  await page.goto('/#/electricity');
  config.name = 'My recipe';
  config.id = 'mine';
  await page.setInputFiles('input[type=file]', { name: 'mine.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(config)) });
  await expect(page.locator('.experiment')).toContainText('My recipe');
  await page.setInputFiles('input[type=file]', { name: 'bad.json', mimeType: 'application/json', buffer: Buffer.from('{"D":1}') });
  await expect(page.getByRole('alert')).toContainText('Could not open bad.json');
});

test('the experiment menu works with the keyboard', async ({ page }) => {
  await page.goto('/#/electricity');
  const menu = picked(page, 'Experiment');
  await menu.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('option')).toHaveCount(8);
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('option')).toHaveCount(0);
  await expect(menu).toHaveText('Planar wave');
  await page.keyboard.type('spi');
  await page.keyboard.press('Enter');
  await expect(menu).toHaveText('Spiral reentry');
  await expect(page.locator('.experiment > p')).toContainText('second stimulus');
});

test('keyboard operation', async ({ page }) => {
  await page.goto('/#/electricity');
  await expect.poll(() => time(page)).toBeGreaterThan(0.5);
  await field(page).focus();
  await page.keyboard.press('Space');
  await expect(page.locator('.status')).toHaveText('Paused');
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('.tip')).toContainText('cell 130, 128');
  const t = await time(page);
  await page.keyboard.press('r');
  await expect.poll(() => time(page)).toBeLessThan(t);
});

test('respects reduced motion by starting paused', async ({ browser }) => {
  const page = await browser.newPage({ reducedMotion: 'reduce' });
  await page.goto('/#/electricity');
  await expect(page.locator('.status')).toHaveText('Paused');
  await expect(button(page, 'Run')).toBeVisible();
  await page.close();
});

test('cell, compare and methods views', async ({ page }) => {
  await page.goto('/#/electricity/cell');
  await expect(page.locator('.verdict')).toContainText('triggers an action potential');
  await page.getByRole('spinbutton', { name: 'Interval to second pulse, exact value' }).fill('27');
  await expect(page.locator('.verdict')).toContainText('still refractory');
  await page.goto('/#/electricity/compare');
  await expect(page.locator('.compare-head .clock')).toContainText('80.0', { timeout: 30_000 });
  await expect(page.locator('table.data tr', { hasText: 'Delay A to B' })).toContainText('+1.8');
  await page.goto('/#/electricity/methods');
  await expect(page.locator('.katex').first()).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Preset outcomes' })).toBeVisible();
});

test('narrow screens: field first, no horizontal scrolling', async ({ browser }) => {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true });
  for (const r of ['tissue', 'cell', 'compare', 'methods']) {
    await page.goto(`/#/electricity/${r}`);
    await page.locator('h1').first().waitFor({ state: 'attached' });
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), r).toBeLessThanOrEqual(0);
  }
  await page.goto('/#/electricity');
  const top = async (name: string) => (await page.locator(name).boundingBox())!.y;
  expect(await top('.experiment')).toBeLessThan(await top('.stage'));
  expect(await top('.stage')).toBeLessThan(await top('.fields'));
  await page.close();
});
