import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { row, startNew, textBox } from './editorHelpers';
import { startWithFakeCore } from './startWithFakeCore';
import { fromMenu } from './menus';

const TWO_PLACEHOLDERS = 'DynamicStrings.IDS_POPUPLIST_SKIN_MSGBOX_PROMPT';
const PERCENT = 'DynamicStrings.IDS_PROGRESSUI_TEMPLATE_PROGRESS';
const LIST = 'Aurora_FileManager.FileManager.CommandMenu.ItemsText';

const help = (page: Page) => page.getByTestId('text-help');
const insert = (page: Page, placeholder: string) => help(page).getByRole('button', { name: placeholder });
const hint = (page: Page) => page.getByTestId('first-time');
const guide = (page: Page) => page.getByRole('dialog', { name: 'How to translate' });

async function choose(page: Page, name: string) {
  await page.getByLabel('Search', { exact: true }).fill(name);
  await row(page, name).click();
}

test.beforeEach(async ({ page }) => {
  await startWithFakeCore(page);
  await startNew(page);
});

test('shows each placeholder as a button, inserts it at the cursor and says which are missing', async ({ page }) => {
  await choose(page, TWO_PLACEHOLDERS);
  await expect(help(page)).toContainText('Aurora replaces these when it shows the text.');
  await expect(insert(page, '%1$s')).toContainText('a name or other text');
  await expect(page.locator('.editor-english mark')).toHaveText(['%1$s', '%2$s']);
  await textBox(page).fill('Radera  nu');
  await expect(help(page)).toContainText('Still missing: %1$s, %2$s');
  await expect(insert(page, '%1$s')).toContainText('missing');

  await textBox(page).evaluate((box: HTMLTextAreaElement) => box.setSelectionRange(7, 7));
  await insert(page, '%2$s').click();
  await expect(textBox(page)).toHaveValue('Radera %2$s nu');
  await expect(textBox(page)).toBeFocused();
  await expect(help(page)).toContainText('Still missing: %1$s');
  await expect(row(page, TWO_PLACEHOLDERS)).toContainText('Radera %2$s nu');
  await page.keyboard.press('Control+z');
  await expect(textBox(page)).toHaveValue('Radera  nu');

  // With the keyboard, where the cursor was left.
  await textBox(page).evaluate((box: HTMLTextAreaElement) => box.setSelectionRange(0, 0));
  await insert(page, '%1$s').press('Enter');
  await expect(textBox(page)).toHaveValue('%1$sRadera  nu');
  await insert(page, '%2$s').click();
  await expect(help(page)).toContainText('All of them are in your translation.');
});

test('shows only the notes that apply to the text', async ({ page }) => {
  // It has no words, so it is listed with the other values only.
  await fromMenu(page, 'More', 'Show other values');
  await choose(page, PERCENT);
  await expect(help(page)).toContainText('This shows one % sign. Keep both.');
  await expect(help(page)).not.toContainText('list');
  await choose(page, LIST);
  await expect(help(page)).toContainText('one choice per line');
  await expect(help(page)).not.toContainText('%');
  await choose(page, 'DynamicStrings.IDS_GAMEUPDATES_MSGBOX_DELETE_PROMPT');
  await expect(help(page)).toBeHidden();
});

test('has a dialog on how to translate, beside the keyboard shortcuts', async ({ page }) => {
  await fromMenu(page, 'Help', 'How to translate');
  for (const words of ['Do not change', 'Scanning %1$s...', 'Scanning Halo 3...', 'Skannar % 1$s...', 'Leave the text in English']) {
    await expect(guide(page)).toContainText(words);
  }
  await guide(page).getByRole('button', { name: 'Close' }).click();
  await expect(guide(page)).toBeHidden();
});

test('points new translators to it until that is closed for good', async ({ page }) => {
  await expect(hint(page)).toContainText('New to this?');
  await hint(page).getByRole('button', { name: 'Read how to translate' }).click();
  await expect(guide(page)).toBeVisible();
  await page.keyboard.press('Escape');
  await hint(page).getByRole('button', { name: 'Do not show again' }).click();
  await expect(hint(page)).toBeHidden();
  await page.reload();
  await startNew(page);
  await expect(hint(page)).toBeHidden();
});

test('fits a narrow screen', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 700 });
  await choose(page, TWO_PLACEHOLDERS);
  await fromMenu(page, 'Help', 'How to translate');
  const overflow = await guide(page).evaluate((dialog) => dialog.scrollWidth - dialog.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
  await page.keyboard.press('Escape');
  const wide = await page.locator('#workspace').evaluate((box) => box.scrollWidth - box.clientWidth);
  expect(wide).toBeLessThanOrEqual(0);
});

test('shows how to move placeholders, with each value marked the same way in every row', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 700 });
  await fromMenu(page, 'Help', 'How to translate');
  await expect(guide(page).getByRole('heading', { name: 'Moving placeholders' })).toBeVisible();
  const table = guide(page).getByRole('table', { name: 'Moving placeholders' });
  await expect(table.getByRole('row')).toHaveText([
    /Text\s*Aurora shows\s*Right or wrong/,
    /Delete %1\$s by %2\$s\?\s*Delete Blue Glow by Anna\?\s*The English/,
    /By %2\$s: delete %1\$s\?\s*By Anna: delete Blue Glow\?\s*Right: moved, with their numbers/,
    /By %1\$s: delete %2\$s\?\s*By Blue Glow: delete Anna\?\s*Wrong: the numbers were changed to follow the new order/,
  ]);
  const lines = await table.locator('.editor-first, .editor-second').evaluateAll((marks) =>
    marks.map((mark) => `${mark.textContent} ${getComputedStyle(mark).textDecorationStyle}`),
  );
  expect(new Set(lines)).toEqual(new Set(['%1$s solid', 'Blue Glow solid', '%2$s dashed', 'Anna dashed']));
  expect(lines).toHaveLength(12);
  const overflow = await guide(page).evaluate((dialog) => dialog.scrollWidth - dialog.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
});

test('the guide needs no scrolling in the window of an ordinary screen', async ({ page }) => {
  await page.setViewportSize({ width: 1600, height: 900 });
  await page.keyboard.press('F1');
  await expect(guide(page)).toBeVisible();
  expect(await guide(page).evaluate((element) => element.scrollHeight - element.clientHeight)).toBe(0);
});
