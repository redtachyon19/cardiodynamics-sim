import { expect, test as base, type Page } from '@playwright/test';

export { expect, type Page };

export const test = base.extend<{ noErrors: void }>({
  noErrors: [async ({ page }, use) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
    await use();
    expect(errors).toEqual([]);
  }, { auto: true }],
});

export const picked = (p: Page, label: string) => p.getByRole('combobox', { name: label });
export async function choose(p: Page, label: string, option: string): Promise<void> {
  await picked(p, label).click();
  await p.getByRole('option', { name: option }).click();
}
export const reading = (p: Page, name: string) => p.locator('.readouts div', { hasText: name }).locator('dd');

export const drawnFraction = (p: Page, png: Buffer) => p.evaluate(async (b64) => {
  const image = new Image();
  image.src = `data:image/png;base64,${b64}`;
  await image.decode();
  const canvas = new OffscreenCanvas(image.width, image.height);
  const ctx = canvas.getContext('2d')!;
  ctx.drawImage(image, 0, 0);
  const { data } = ctx.getImageData(0, 0, image.width, image.height);
  let drawn = 0;
  for (let i = 0; i < data.length; i += 4)
    if (Math.abs(data[i] - 15) + Math.abs(data[i + 1] - 13) + Math.abs(data[i + 2] - 13) > 24) drawn++;
  return drawn / (data.length / 4);
}, png.toString('base64'));
