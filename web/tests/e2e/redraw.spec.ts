import { expect, test } from '@playwright/test';
import type { Locator, Page } from '@playwright/test';
import { row, startNew, textBox, translatableNames } from './editorHelpers';
import { startWithFakeCore } from './startWithFakeCore';

/** Changes a field without the pointer or the focus, as a check or a redraw that comes by itself does. */
async function change(field: Locator, value: string): Promise<void> {
  await field.evaluate((element: HTMLInputElement, next) => {
    element.value = next;
    element.dispatchEvent(new Event('input', { bubbles: true }));
    element.dispatchEvent(new Event('change', { bubbles: true }));
  }, value);
}

async function pressOn(page: Page, target: Locator): Promise<void> {
  await target.hover();
  await page.mouse.down();
}

async function open(page: Page): Promise<string[]> {
  await startWithFakeCore(page);
  await startNew(page);
  return translatableNames();
}

test('a row is chosen though the check redraws the list during the click', async ({ page }) => {
  const [first = '', second = ''] = await open(page);
  await row(page, first).click();
  await pressOn(page, row(page, second).locator('.editor-translation'));
  await change(textBox(page), '');
  await expect(row(page, first).getByRole('img', { name: 'Warning' })).toBeVisible();
  await page.mouse.up();
  await expect(row(page, second)).toHaveAttribute('aria-selected', 'true');
});

test('a row is chosen though the direction of the language changes during the click', async ({ page }) => {
  const [, second = ''] = await open(page);
  await pressOn(page, row(page, second).locator('.editor-source'));
  await change(page.getByLabel('Language code'), 'he-IL');
  await page.mouse.up();
  await expect(row(page, second)).toHaveAttribute('aria-selected', 'true');
});

test('a redraw keeps the focus and how far the list is scrolled', async ({ page }) => {
  const [first = ''] = await open(page);
  await row(page, first).click();
  const rows = page.locator('[data-part="rows"]');
  await rows.evaluate((element) => {
    element.scrollTop = 600;
  });
  await expect(row(page, first)).toHaveCount(1);
  await change(page.getByLabel('Language code'), 'he-IL');
  await expect(page.locator('[data-part="list"]')).toBeFocused();
  expect(await rows.evaluate((element) => element.scrollTop)).toBe(600);
});

test('a problem is followed though the list of problems changes during the click', async ({ page }) => {
  await open(page);
  await page.getByRole('button', { name: /^Problems/ }).click();
  // A new translation has no language code yet.
  const problem = page.locator('#problems button').first();
  await pressOn(page, problem);
  await change(page.getByLabel('Folder name'), 'x'.repeat(60));
  await expect(page.getByRole('button', { name: /folder name must be/ })).toBeAttached();
  await page.mouse.up();
  await expect(page.getByRole('dialog', { name: 'Details and flag' })).toBeVisible();
});
