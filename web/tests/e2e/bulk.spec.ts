import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { openWith, progress, progressLine, row, startNew, textBox, translatableNames } from './editorHelpers';
import { englishTexts } from './files';
import { startWithFakeCore } from './startWithFakeCore';

test.beforeEach(async ({ page }) => {
  await startWithFakeCore(page);
});

/** Three names with exactly the same English. */
async function repeatedNames(): Promise<[string, string, string]> {
  const english = new Map(await englishTexts());
  const names = await translatableNames();
  const same = names.filter((name) => english.get(name) === 'Open');
  const [first, second, third] = same;
  if (first === undefined || second === undefined || third === undefined) {
    throw new Error('The English file no longer repeats "Open" three times.');
  }
  return [first, second, third];
}

const dialog = (page: Page) => page.getByRole('dialog');

async function selectBySearch(page: Page, name: string): Promise<void> {
  await page.getByRole('searchbox', { name: 'Search', exact: true }).fill(name);
  await row(page, name).click();
  await page.getByRole('searchbox', { name: 'Search', exact: true }).fill('');
  await row(page, name).click();
}

test('chooses only the rows with something to translate, never more than All counts', async ({ page }) => {
  await startNew(page);
  const all = (await translatableNames()).length.toLocaleString('en-US');
  const filter = page.getByRole('button', { name: /^All / });
  await expect(filter).toHaveText(`All ${all}`);
  // With the other values shown too, and without them.
  for (const [showOthers, label] of [
    [false, `Choose all ${all} shown`],
    [true, `Choose the ${all} to translate`],
  ] as const) {
    if (showOthers) {
      await page.getByRole('button', { name: 'More', exact: true }).click();
      await page.locator('#other-values').click();
    }
    await row(page, (await translatableNames())[0] ?? '').click();
    await page.getByRole('button', { name: label }).click();
    await expect(page.getByText(`${all} texts chosen`)).toBeVisible();
  }
});

test('counts the rows that are shown, with the other values and without', async ({ page }) => {
  await startNew(page);
  const number = async (filter: string) =>
    Number((await page.locator(`button[data-filter="${filter}"] [data-count]`).textContent())?.replaceAll(',', ''));
  const rows = async () => Number(await page.getByRole('grid', { name: 'Texts' }).getAttribute('aria-rowcount')) - 1;
  const others = async () => {
    await page.getByRole('button', { name: 'More', exact: true }).click();
    await page.locator('#other-values').click();
  };
  const before = await number('all');
  const left = await progress(page).textContent();
  expect(await rows()).toBe(before);
  await others();
  expect(await number('all')).toBeGreaterThan(before);
  // What is left to translate is the same, whatever the list shows.
  await expect(progress(page)).toHaveText(left ?? '');
  await page.locator('.editor-row .editor-status').first().click();
  expect((await number('todo')) + (await number('finished'))).toBe(await number('all'));
  for (const filter of ['todo', 'finished', 'all']) {
    await page.locator(`button[data-filter="${filter}"]`).click();
    expect(await rows()).toBe(await number(filter));
  }
  const total = (await number('all')).toLocaleString('en-US');
  await expect(page.locator('[data-part="section"] option').first()).toHaveText(`All sections (1 of ${total})`);
  await page.locator('button[data-filter="todo"]').click();
  await others();
  expect(await number('all')).toBe(before);
  expect(await rows()).toBe(await number('todo'));
});

test('lists the empty texts only when they are asked for', async ({ page }) => {
  await startNew(page);
  const rows = async () => Number(await page.getByRole('grid', { name: 'Texts' }).getAttribute('aria-rowcount')) - 1;
  const count = page.locator('button[data-filter="all"] [data-count]');
  const toggle = async (setting: string, pressed: boolean) => {
    await page.getByRole('button', { name: 'More', exact: true }).click();
    const button = page.locator(setting);
    await expect(button).toHaveAttribute('aria-pressed', String(pressed));
    await button.click();
  };
  const [on, off] = [true, false];
  const before = await rows();
  await toggle('#other-values', off);
  const withOthers = await rows();
  await toggle('#empty-texts', off);
  const everything = await rows();
  await expect(count).toHaveText(everything.toLocaleString('en-US'));
  await toggle('#other-values', on);
  // Each setting shows its own rows.
  expect((await rows()) - before).toBe(everything - withOthers);
  await toggle('#empty-texts', on);
  expect(await rows()).toBe(before);
});

test('lists the credit with a note, though a translation is complete without it', async ({ page }) => {
  await startNew(page);
  const credit = row(page, 'DynamicStrings.IDS_LOCALE_TRANSLATIONBY');
  await page.getByRole('searchbox', { name: 'Search', exact: true }).fill('TRANSLATIONBY');
  await expect(credit).toContainText('Who translated it');
  await credit.click();
  await expect(page.getByTestId('text-help')).toContainText('Aurora shows it on its About screen');
  await expect(progress(page)).toHaveText(await progressLine(0));
  const todo = page.locator('button[data-filter="todo"] [data-count]');
  const [, left = ''] = /, ([\d,]+) left/.exec(await progressLine(0)) ?? [];
  await expect(todo).toHaveText(left);
  await credit.getByRole('checkbox').click();
  const [, fewer = ''] = /, ([\d,]+) left/.exec(await progressLine(1)) ?? [];
  await expect(progress(page)).toHaveText(`0%, ${fewer} left`);
  await expect(todo).toHaveText(fewer);
  // The card on the start page has the same number.
  const card = page.locator('#saved-list');
  await expect(card).toContainText(`${fewer} left`);
  await credit.getByRole('checkbox').click();
  await expect(card).toContainText(`${left} left`);
});

test('shows the whole name of a text under its state', async ({ page }) => {
  await startNew(page);
  const [name = ''] = (await translatableNames()).sort((a, b) => b.length - a.length);
  await page.getByRole('searchbox', { name: 'Search', exact: true }).fill(name);
  await row(page, name).click();
  const shown = page.locator('[data-part="name"]');
  await expect(shown).toHaveText(name);
  expect(await shown.evaluate((element) => element.scrollWidth - element.clientWidth)).toBeLessThanOrEqual(0);
  const state = await page.locator('[data-part="state"]').boundingBox();
  expect((await shown.boundingBox())?.y).toBeGreaterThanOrEqual((state?.y ?? 0) + (state?.height ?? 0));
});

test('fills the same English, leaves other translations alone, and can be undone', async ({ page }) => {
  const [first, second, third] = await repeatedNames();
  await openWith(page, [
    [first, 'Öppna'],
    [second, 'Visa'],
  ]);
  const before = await progress(page).textContent();
  await selectBySearch(page, first);
  await page.keyboard.press('Control+Shift+A');
  await expect(dialog(page)).toContainText(/\d+ texts will change/);
  await expect(dialog(page)).toContainText('1 of them already has a different translation');
  await dialog(page).getByRole('button', { name: 'Fill' }).click();
  await selectBySearch(page, third);
  await expect(textBox(page)).toHaveValue('Öppna');
  await selectBySearch(page, second);
  await expect(textBox(page)).toHaveValue('Visa');
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(progress(page)).toHaveText(before ?? '');
  await selectBySearch(page, third);
  await expect(textBox(page)).toHaveValue('Open');
});

test('overwrites other translations only when told to', async ({ page }) => {
  const [first, second] = await repeatedNames();
  await openWith(page, [
    [first, 'Öppna'],
    [second, 'Visa'],
  ]);
  await selectBySearch(page, first);
  await page.getByRole('button', { name: /^Use for all / }).click();
  await dialog(page).getByRole('checkbox').uncheck();
  await dialog(page).getByRole('button', { name: 'Fill' }).click();
  await selectBySearch(page, second);
  await expect(textBox(page)).toHaveValue('Öppna');
});

test('does not fill from a text that is still English', async ({ page }) => {
  const [first] = await repeatedNames();
  await startNew(page);
  await selectBySearch(page, first);
  await page.getByRole('button', { name: /^Use for all / }).click();
  await expect(page.getByRole('status')).toContainText('still the English');
  await expect(dialog(page)).toBeHidden();
});

test('replaces a translation everywhere after saying how many texts change', async ({ page }) => {
  const [first, second, third] = await repeatedNames();
  await openWith(page, [
    [first, 'Öppna'],
    [second, 'Öppna'],
    [third, 'Öppna inte'],
  ]);
  await selectBySearch(page, first);
  await textBox(page).fill('Visa');
  await page.getByRole('button', { name: 'Find and replace' }).click();
  const bar = page.getByRole('group', { name: 'Find and replace' });
  await expect(bar.getByLabel('Find in the Swedish')).toHaveValue('Öppna');
  await expect(bar.getByLabel('Replace with')).toHaveValue('Visa');
  await expect(bar.getByLabel('Only whole translations')).toBeChecked();
  await bar.getByRole('button', { name: 'Replace in 1 text' }).click();
  await bar.getByRole('button', { name: 'Close' }).click();
  await selectBySearch(page, second);
  await expect(textBox(page)).toHaveValue('Visa');
  await selectBySearch(page, third);
  await expect(textBox(page)).toHaveValue('Öppna inte');
});

test('lists what replacing will change, and afterwards what it changed', async ({ page }) => {
  const [first, second, third] = await repeatedNames();
  await openWith(page, [
    [first, 'Öppna skivan'],
    [second, 'Stäng skivan'],
    [third, 'Något annat'],
  ]);
  await row(page, (await translatableNames())[0] ?? '').click();
  await page.getByRole('button', { name: 'Find and replace' }).click();
  const bar = page.getByRole('group', { name: 'Find and replace' });
  const rows = page.locator('.editor-row');
  await bar.getByLabel('Only whole translations').uncheck();
  await bar.getByLabel('Find in the Swedish').fill('skivan');
  await expect(rows).toHaveCount(2);
  await expect(row(page, first).locator('mark')).toHaveText('skivan');
  await bar.getByLabel('Replace with').fill('disken');
  await expect(row(page, first).locator('del')).toHaveText('skivan');
  await expect(row(page, first).locator('ins')).toHaveText('disken');

  await bar.getByRole('button', { name: 'Replace in 2 texts' }).click();
  await expect(bar).toContainText('2 texts were changed');
  await expect(rows).toHaveCount(2);
  await expect(row(page, second).locator('del')).toHaveText('skivan');
  await expect(row(page, second).locator('ins')).toHaveText('disken');
  await expect(bar.getByRole('button', { name: /^Replace in / })).toBeDisabled();
  // Each can be looked at.
  await row(page, second).click();
  await expect(textBox(page)).toHaveValue('Stäng disken');

  // Undone, they are what would change again.
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(bar.getByRole('button', { name: 'Replace in 2 texts' })).toBeEnabled();
  await bar.getByRole('button', { name: 'Close' }).click();
  await expect(row(page, second).locator('del')).toHaveCount(0);
  await expect(row(page, second)).toContainText('Stäng skivan');
  expect(await rows.count()).toBeGreaterThan(2);
});

test('replaces only in the texts that the filters leave in the list', async ({ page }) => {
  const [first, second] = await repeatedNames();
  await openWith(page, [
    [first, 'Öppna skivan'],
    [second, 'Stäng skivan'],
  ]);
  await page.getByRole('searchbox', { name: 'Search', exact: true }).fill('Stäng');
  await page.getByRole('button', { name: 'Find and replace' }).click();
  const bar = page.getByRole('group', { name: 'Find and replace' });
  await bar.getByLabel('Find in the Swedish').fill('skivan');
  await bar.getByLabel('Replace with').fill('disken');
  await bar.getByRole('button', { name: 'Replace in 1 text' }).click();
  await bar.getByRole('button', { name: 'Close' }).click();
  await page.getByRole('searchbox', { name: 'Search', exact: true }).fill('');
  await expect(row(page, first)).toContainText('Öppna skivan');
  await expect(row(page, second)).toContainText('Stäng disken');
});

test('asks before resetting finished texts and says how many', async ({ page }) => {
  const names = await translatableNames();
  const [first = '', second = '', third = ''] = names;
  await openWith(page, [
    [first, 'ett'],
    [second, 'två'],
  ]);
  await row(page, first).click();
  await row(page, third).click({ modifiers: ['Shift'] });
  await page.getByRole('button', { name: 'Reset to English' }).click();
  await expect(dialog(page)).toContainText('2 of the selected texts differ from the English');
  await dialog(page).getByRole('button', { name: 'Cancel' }).click();
  await expect(row(page, first)).toContainText('ett');
  await page.getByRole('button', { name: 'Reset to English' }).click();
  await dialog(page).getByRole('button', { name: 'Reset them' }).click();
  await expect(row(page, first)).not.toContainText('ett');
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(row(page, first)).toContainText('ett');
  await expect(row(page, second)).toContainText('två');
});

test('asks before resetting texts that are not marked finished, and says how many were reset', async ({ page }) => {
  const [first = '', second = ''] = await translatableNames();
  await startNew(page);
  await row(page, first).click();
  await textBox(page).fill('half done');
  await page.getByRole('button', { name: 'Reset to English' }).click();
  await expect(dialog(page)).toContainText('1 of the selected texts differs from the English');
  await dialog(page).getByRole('button', { name: 'Cancel' }).click();
  await expect(textBox(page)).toHaveValue('half done');
  await row(page, second).click({ modifiers: ['Shift'] });
  await row(page, first).click({ modifiers: ['Control'] });
  await row(page, first).click({ modifiers: ['Control'] });
  await page.getByRole('button', { name: 'Reset to English' }).click();
  await dialog(page).getByRole('button', { name: 'Reset them' }).click();
  await expect(page.getByRole('status')).toHaveText('1 text was reset to the English.');
});

test('keeps the undo of a fill when one other row is marked', async ({ page }) => {
  const [first, second] = await repeatedNames();
  await openWith(page, [[first, 'Öppna']]);
  await selectBySearch(page, first);
  await page.getByRole('button', { name: /^Use for all / }).click();
  await dialog(page).getByRole('button', { name: 'Fill' }).click();
  const names = await translatableNames();
  await row(page, names[0] ?? '').click();
  await page.getByRole('button', { name: /^Same in / }).click();
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(row(page, second)).not.toContainText('Öppna');
  await expect(row(page, names[0] ?? '')).toHaveClass(/finished/);
  await expect(page.getByRole('grid', { name: 'Texts' })).toBeFocused();
});
