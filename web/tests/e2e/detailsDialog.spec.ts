import { expect, test } from '@playwright/test';
import { openDetails } from './details';
import { choose, completeSource, packFile } from './files';
import { startWithFakeCore } from './startWithFakeCore';

const SCREEN = { width: 1280, height: 800 };
/** A pixel can be left over when the free space is divided. */
const ROUNDING = 1;
const OUTSIDE = { x: 5, y: 5 };

test.beforeEach(async ({ page }) => {
  await page.setViewportSize(SCREEN);
  await startWithFakeCore(page);
  await choose(page, packFile('a.xzp', await completeSource()));
});

test('the details are in the middle of the screen, with every field and the flag in sight', async ({ page }) => {
  await openDetails(page);
  const box = await page.locator('#details-panel').boundingBox();
  const left = box?.x ?? 0;
  const top = box?.y ?? 0;
  expect(left).toBeGreaterThan(0);
  expect(Math.abs(SCREEN.width - (box?.width ?? 0) - 2 * left)).toBeLessThanOrEqual(ROUNDING);
  expect(Math.abs(SCREEN.height - (box?.height ?? 0) - 2 * top)).toBeLessThanOrEqual(ROUNDING);
  for (const field of await page.locator('#details input').all()) {
    await expect(field).toBeInViewport({ ratio: 1 });
  }
  await expect(page.getByAltText('Chosen flag')).toBeInViewport({ ratio: 1 });
});

test('the flags to choose from are in sight at once, and choosing one moves nothing', async ({ page }) => {
  await openDetails(page);
  const before = await page.locator('#details-panel').boundingBox();
  await expect(page.getByRole('button', { name: 'Abkhazia' })).toBeInViewport({ ratio: 1 });
  await page.getByLabel('Search flags').fill('swe');
  await page.getByRole('button', { name: 'Sweden' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'The flag is chosen.' }).first()).toBeAttached();
  expect(await page.locator('#details-panel').boundingBox()).toEqual(before);
  await expect(page.getByLabel('Or use your own image')).toBeInViewport({ ratio: 1 });
});

test('a click outside closes the details and keeps what was typed', async ({ page }) => {
  await openDetails(page);
  const translator = page.locator('#details input[name="translator"]');
  await translator.fill('Nils');
  await page.mouse.click(OUTSIDE.x, OUTSIDE.y);
  await expect(page.locator('#details-panel')).toBeHidden();
  await openDetails(page);
  await expect(translator).toHaveValue('Nils');
});

test('an empty name for Aurora shows the translator that is used instead', async ({ page }) => {
  await openDetails(page);
  const credit = page.getByLabel('Name shown in Aurora (optional)');
  await page.getByLabel('Translator', { exact: true }).fill('Göran');
  await expect(credit).toHaveValue('');
  await expect(credit).toHaveAttribute('placeholder', 'Göran');
  await expect(credit).toHaveAccessibleDescription('Leave empty to use the name under Translator.');
});
