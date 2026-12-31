import { expect, test } from '@playwright/test';
import type { Locator, Page } from '@playwright/test';
import { row, startNew, translatableNames } from './editorHelpers';
import { startWithFakeCore } from './startWithFakeCore';

test.beforeEach(async ({ page }) => {
  await startWithFakeCore(page);
});

const grid = (page: Page) => page.getByRole('grid', { name: 'Texts' });

/** Where each cell of a row starts and how wide it is, in whole pixels. */
const columns = (cells: Locator) =>
  cells.evaluateAll((elements) =>
    elements.map((element) => {
      const box = element.getBoundingClientRect();
      return [Math.round(box.x), Math.round(box.width)];
    }),
  );

test('keeps headings and cells in the same columns at every text size', async ({ page }) => {
  const names = await translatableNames();
  await startNew(page);
  const headings = grid(page).getByRole('columnheader');
  const cells = row(page, names[0] ?? '').getByRole('gridcell');
  await expect(headings).toHaveCount(4);
  await expect(cells).toHaveCount(4);
  expect(await columns(headings)).toEqual(await columns(cells));
  for (let step = 0; step < 8; step += 1) {
    await grid(page).press('Control+Equal');
  }
  expect(await columns(headings)).toEqual(await columns(cells));
  for (let step = 0; step < 12; step += 1) {
    await grid(page).press('Control+Minus');
  }
  expect(await columns(headings)).toEqual(await columns(cells));
});

test('keeps the headings in place while the rows scroll', async ({ page }) => {
  const names = await translatableNames();
  await startNew(page);
  const heading = grid(page).getByRole('columnheader').first();
  // Measured from the table, since the page itself may scroll to it.
  const place = async () => ((await heading.boundingBox())?.y ?? 0) - ((await grid(page).boundingBox())?.y ?? 0);
  const before = await place();
  await grid(page).press('End');
  await expect(row(page, names.at(-1) ?? '')).toBeInViewport({ ratio: 1 });
  expect(await place()).toBeCloseTo(before, 0);
  // The row the keyboard goes to is never under the headings.
  await grid(page).press('Home');
  const first = await row(page, names[0] ?? '').boundingBox();
  const head = await heading.boundingBox();
  expect(first?.y).toBeGreaterThanOrEqual(Math.floor((head?.y ?? 0) + (head?.height ?? 0)));
});

test('tells screen readers the number of rows, their place and the sorting', async ({ page }) => {
  const names = await translatableNames();
  await startNew(page);
  await expect(grid(page)).toHaveAttribute('aria-rowcount', String(names.length + 1));
  await expect(row(page, names[2] ?? '')).toHaveAttribute('aria-rowindex', '4');
  const english = grid(page).getByRole('columnheader', { name: 'English' });
  await expect(english).not.toHaveAttribute('aria-sort');
  await english.getByRole('button', { name: 'English' }).click();
  await expect(english).toHaveAttribute('aria-sort', 'ascending');
  await english.getByRole('button', { name: 'English' }).press('Enter');
  await expect(english).toHaveAttribute('aria-sort', 'descending');
  await expect(page.getByLabel('Sort by')).toBeHidden();
});

test('shows the arrow next to what the list is sorted by', async ({ page }) => {
  const names = await translatableNames();
  await startNew(page);
  const english = grid(page).getByRole('columnheader', { name: 'English' });
  const byName = english.getByRole('button', { name: 'Sort by name' });
  await byName.click();
  await expect(byName).toHaveAttribute('data-direction', 'ascending');
  await expect(byName).toHaveAccessibleDescription('Sorted, ascending');
  await expect(grid(page).locator('[data-direction]')).toHaveCount(1);
  await expect(english).not.toHaveAttribute('aria-sort');
  await expect(grid(page).locator('.editor-row').first()).toHaveAttribute('data-name', [...names].sort()[0] ?? '');
  await byName.click();
  await expect(byName).toHaveAttribute('data-direction', 'descending');
  await english.getByRole('button', { name: 'English' }).click();
  await expect(grid(page).locator('[data-direction]')).toHaveText('English');
  await expect(byName).not.toHaveAttribute('aria-description');
});

test('sorts by name from the choice of sorting when the column is too narrow for a button', async ({ page }) => {
  const names = await translatableNames();
  await page.setViewportSize({ width: 701, height: 800 });
  await startNew(page);
  const english = grid(page).getByRole('columnheader', { name: 'English' });
  await expect(english.getByRole('button', { name: 'Sort by name' })).toBeHidden();
  await page.getByLabel('Sort by').selectOption({ label: 'Name, A to Z' });
  await expect(grid(page).locator('.editor-row').first()).toHaveAttribute('data-name', [...names].sort()[0] ?? '');
  await english.getByRole('button', { name: 'English' }).click();
  await expect(page.getByLabel('Sort by')).toHaveValue('english ascending');
});

test('scrolls only the rows, and a click anywhere in them leaves the keys to the list', async ({ page }) => {
  const names = await translatableNames();
  await startNew(page);
  const rows = page.locator('[data-part="rows"]');
  const head = await page.locator('[data-part="head"]').boundingBox();
  expect((await rows.boundingBox())?.y).toBeCloseTo((head?.y ?? 0) + (head?.height ?? 0), 0);
  await row(page, names[0] ?? '').locator('.editor-status').click();
  await expect(grid(page)).toBeFocused();
  await rows.focus();
  await expect(grid(page)).toBeFocused();
});

test('offers one choice of sorting in place of the headings on a narrow screen', async ({ page }) => {
  await page.setViewportSize({ width: 400, height: 800 });
  await startNew(page);
  await expect(grid(page).getByRole('columnheader')).toHaveCount(0);
  const rows = page.locator('.editor-row .editor-source');
  const first = await rows.first().textContent();
  await page.getByLabel('Sort by').selectOption({ label: 'English, Z to A' });
  await expect(rows.first()).not.toHaveText(first ?? '');
  await page.getByLabel('Sort by').selectOption({ label: 'File order' });
  await expect(rows.first()).toHaveText(first ?? '');
});
