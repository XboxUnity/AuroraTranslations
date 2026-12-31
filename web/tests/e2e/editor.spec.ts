import { expect, test } from '@playwright/test';
import { fakeCore } from '../fakeCore';
import { openWith, progress, row, startNew, textBox, translatableNames, progressLine } from './editorHelpers';
import { downloadFrom, englishTexts } from './files';
import { startWithFakeCore } from './startWithFakeCore';
import { fromMenu } from './menus';

test.beforeEach(async ({ page }) => {
  await startWithFakeCore(page);
});

test('Ctrl+Enter saves, marks finished and goes on, three rows in a row', async ({ page }) => {
  const names = await translatableNames();
  const [first = '', second = '', third = '', fourth = ''] = names;
  await startNew(page);
  await expect(progress(page)).toHaveText(await progressLine(0));
  await row(page, first).click();
  for (const [index, [name, next]] of [
    [first, second],
    [second, third],
    [third, fourth],
  ].entries()) {
    await textBox(page).fill(`text ${index + 1}`);
    await textBox(page).press('Control+Enter');
    await expect(row(page, name ?? '')).toContainText(`text ${index + 1}`);
    await expect(row(page, next ?? '')).toHaveAttribute('aria-selected', 'true');
    await expect(textBox(page)).toBeFocused();
  }
  await expect(progress(page)).toHaveText(await progressLine(3));
});

test('Ctrl+Enter does not jump when sorted by translation', async ({ page }) => {
  await startNew(page);
  // The column is named after the language.
  await page.getByRole('button', { name: /^Swedish/ }).click();
  const rows = page.locator('.editor-row');
  const names = await rows.evaluateAll((elements) => elements.map((element) => element.getAttribute('data-name')));
  await rows.nth(0).click();
  await textBox(page).fill('zzz last of all');
  await textBox(page).press('Control+Enter');
  await expect(row(page, names[1] ?? '')).toHaveAttribute('aria-selected', 'true');
});

test('draws only the visible rows and scrolls to the last one', async ({ page }) => {
  const english = await englishTexts();
  await startNew(page);
  await fromMenu(page, 'More', 'Show other values');
  const list = page.getByRole('grid', { name: 'Texts' });
  expect(await page.locator('.editor-row').count()).toBeLessThan(100);
  await list.focus();
  await list.press('End');
  const last = english.at(-1)?.[0] ?? '';
  await expect(row(page, last)).toBeInViewport();
  await expect(row(page, last)).toHaveAttribute('aria-selected', 'true');
  expect(await page.locator('.editor-row').count()).toBeLessThan(100);
});

test('selects several rows with the mouse and the keyboard', async ({ page }) => {
  const names = await translatableNames();
  await startNew(page);
  await row(page, names[0] ?? '').click();
  await row(page, names[2] ?? '').click({ modifiers: ['Shift'] });
  await expect(page.getByTestId('selected')).toHaveText('3 texts chosen');
  await row(page, names[1] ?? '').click({ modifiers: ['Control'] });
  await expect(page.getByTestId('selected')).toHaveText('2 texts chosen');
  await row(page, names[4] ?? '').click();
  await page.getByRole('grid', { name: 'Texts' }).press('Shift+ArrowDown');
  await expect(page.getByTestId('selected')).toHaveText('2 texts chosen');
});

test('filters by section, search and finished', async ({ page }) => {
  const names = await translatableNames();
  const first = names[0] ?? '';
  await openWith(page, [[first, 'Kalle Anka']]);
  await page.keyboard.press('Control+f');
  await expect(page.getByRole('searchbox', { name: 'Search', exact: true })).toBeFocused();
  await page.getByRole('searchbox', { name: 'Search', exact: true }).fill('kalle');
  await expect(page.locator('.editor-row')).toHaveCount(1);
  await page.getByRole('button', { name: /^To do/ }).click();
  await expect(page.locator('.editor-row')).toHaveCount(0);
  await expect(page.getByText('No texts match.')).toBeVisible();
  await page.getByRole('searchbox', { name: 'Search', exact: true }).fill('');
  await page.getByLabel('Section').selectOption('DynamicStrings');
  await expect(page.locator('.editor-row').first()).toHaveAttribute('data-name', /^DynamicStrings\./);
});

test('keeps CR LF in edited texts and leaves the others as they were', async ({ page }) => {
  const names = await translatableNames();
  const [first = '', second = ''] = names;
  const source = await openWith(page, [
    [first, 'one\r\ntwo'],
    [second, 'left\nalone'],
  ]);
  await row(page, second).click();
  await row(page, first).click();
  await expect(textBox(page)).toHaveValue('one\ntwo');
  await textBox(page).press('Control+End');
  await textBox(page).press('Enter');
  await textBox(page).pressSequentially('three');
  await textBox(page).press('Control+s');
  const { bytes } = await downloadFrom(page, 'strings.xml');
  const saved = new Map(fakeCore.readStrings('strings.xml', bytes));
  expect(saved.get(first)).toBe('one\r\ntwo\r\nthree');
  expect(saved.get(second)).toBe('left\nalone');
  expect([...saved.keys()]).toEqual(source.strings.map(([name]) => name));
});

test('shows problems on their row, and goes there from the list', async ({ page }) => {
  const names = await translatableNames();
  const last = names.at(-1) ?? '';
  await openWith(page, [[last, '']]);
  await page.getByRole('button', { name: /^Problems 1$/ }).click();
  await expect(page.locator('.editor-row')).toHaveCount(1);
  await row(page, last).click();
  await expect(row(page, last)).toBeInViewport();
  await expect(row(page, last)).toHaveAttribute('aria-selected', 'true');
  await expect(row(page, last).getByRole('img', { name: 'Warning' })).toBeVisible();
  await expect(page.getByTestId('row-problems')).toContainText('is empty');
});

test('the text box takes the direction of what is typed', async ({ page }) => {
  const names = await translatableNames();
  await startNew(page);
  await row(page, names[0] ?? '').click();
  await textBox(page).fill('שלום');
  await expect(textBox(page)).toHaveCSS('direction', 'rtl');
  await textBox(page).fill('hello');
  await expect(textBox(page)).toHaveCSS('direction', 'ltr');
});

test('changes the text size of the list and remembers it', async ({ page }) => {
  const names = await translatableNames();
  await startNew(page);
  const size = () => row(page, names[0] ?? '').evaluate((element) => parseFloat(getComputedStyle(element).fontSize));
  const list = page.getByRole('grid', { name: 'Texts' });
  const before = await size();
  await list.press('Control+Equal');
  expect(await size()).toBeGreaterThan(before);
  await list.hover();
  await page.keyboard.down('Control');
  await page.mouse.wheel(0, -100);
  await page.keyboard.up('Control');
  await expect.poll(size).toBeGreaterThan(before + 1);
  const chosen = await size();
  await page.reload();
  await startNew(page);
  expect(await size()).toBe(chosen);
});

test('shows the shortcuts in a dialog that leaves everything as it was', async ({ page }) => {
  const [first = ''] = await translatableNames();
  await startNew(page);
  await row(page, first).click();
  await textBox(page).focus();
  const open = () => page.keyboard.press('Shift+F1');
  const dialog = page.getByRole('dialog', { name: 'Keyboard shortcuts' });
  await expect(dialog).toBeHidden();
  await open();
  for (const keys of ['Ctrl+Enter', 'Ctrl+S', 'Ctrl+F', 'Ctrl+Shift+A', 'Ctrl+mouse wheel']) {
    await expect(dialog).toContainText(keys);
  }
  await page.keyboard.press('Control+f');
  await page.keyboard.press('Control+Enter');
  await expect(dialog).toBeVisible();
  await expect(progress(page)).toHaveText(await progressLine(0));
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(textBox(page)).toBeFocused();
  await expect(row(page, first)).toHaveAttribute('aria-selected', 'true');

  await open();
  // A click on the dialog itself keeps it open.
  await dialog.getByRole('heading').click();
  await expect(dialog).toBeVisible();
  await page.mouse.click(5, 5);
  await expect(dialog).toBeHidden();
  await open();
  await dialog.getByRole('button', { name: 'Close' }).click();
  await expect(dialog).toBeHidden();
  await expect(textBox(page)).toBeFocused();
});

test('fits the shortcuts into one column on a narrow screen', async ({ page }) => {
  await page.setViewportSize({ width: 400, height: 500 });
  await startNew(page);
  await fromMenu(page, 'Help', 'Keyboard shortcuts');
  const dialog = page.getByRole('dialog', { name: 'Keyboard shortcuts' });
  const keys = await dialog.locator('dt').first().boundingBox();
  const meaning = await dialog.locator('dd').first().boundingBox();
  expect(meaning?.y).toBeGreaterThan(keys?.y ?? 0);
  expect(meaning?.x).toBe(keys?.x);
  await dialog.locator('dd').last().scrollIntoViewIfNeeded();
  await expect(dialog.locator('dd').last()).toBeInViewport();
});

test('a held Ctrl+Enter finishes one text only', async ({ page }) => {
  const names = await translatableNames();
  await startNew(page);
  await row(page, names[0] ?? '').click();
  await textBox(page).focus();
  await page.keyboard.down('Control');
  await page.keyboard.down('Enter');
  await page.keyboard.down('Enter');
  await page.keyboard.down('Enter');
  await page.keyboard.up('Enter');
  await page.keyboard.up('Control');
  await expect(progress(page)).toHaveText(await progressLine(1));
});

test('gives rows ids from their names and follows the active one', async ({ page }) => {
  const names = await translatableNames();
  await startNew(page);
  const list = page.getByRole('grid', { name: 'Texts' });
  const activeId = () => list.getAttribute('aria-activedescendant');
  const idOf = (name: string) => row(page, name).getAttribute('id');
  await row(page, names[1] ?? '').click();
  expect(await activeId()).toBe(await idOf(names[1] ?? ''));
  expect(await idOf(names[1] ?? '')).toContain(names[1]);
  // Scrolled far away, the active row is still there to be pointed at.
  await page.locator('[data-part="rows"]').evaluate((element) => {
    element.scrollTop = element.scrollHeight;
  });
  await expect(row(page, names.at(-1) ?? '')).toBeVisible();
  expect(await activeId()).toBe(await idOf(names[1] ?? ''));
});

test('names its dialogs', async ({ page }) => {
  const [first = ''] = await translatableNames();
  await startNew(page);
  await row(page, first).click();
  await textBox(page).fill('x');
  await page.getByRole('button', { name: 'Reset to English' }).click();
  await expect(page.getByRole('dialog', { name: 'Reset to English' })).toBeVisible();
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Find and replace' }).click();
  await expect(page.getByRole('group', { name: 'Find and replace' })).toBeVisible();
});
