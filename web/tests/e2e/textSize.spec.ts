import { expect, test } from '@playwright/test';
import { fakeCore } from '../fakeCore';
import { row, startNew, textBox } from './editorHelpers';
import { downloadFrom, englishTexts } from './files';
import { fromMenu } from './menus';
import { startWithFakeCore } from './startWithFakeCore';

/** A text whose size the English leaves automatic. */
async function sized(): Promise<{ text: string; size: string }> {
  const english = new Map(await englishTexts());
  for (const [name, value] of english) {
    const text = name.replace(/\.PointSize$/, '.Text');
    const wording = english.get(text);
    if (text !== name && value === '-1.000000' && wording !== undefined && /[a-z]{3}/i.test(wording)) {
      return { text, size: name };
    }
  }
  throw new Error('No text with an automatic size.');
}

test('sets the size of a text with the text itself, without marking it finished', async ({ page }) => {
  const { text, size } = await sized();
  await startWithFakeCore(page);
  await startNew(page);
  const before = await page.getByTestId('progress').textContent();
  await page.getByLabel('Search', { exact: true }).fill(text);
  await row(page, text).click();
  const value = page.getByRole('spinbutton', { name: 'Text size' });
  const automatic = page.getByRole('button', { name: 'Automatic', exact: true });
  await expect(automatic).toHaveAttribute('aria-pressed', 'true');
  await expect(value).toHaveValue('');
  await page.getByRole('button', { name: 'Smaller' }).click();
  await expect(value).toHaveValue('27');
  await value.fill('36');
  await expect(row(page, text).getByRole('img', { name: 'Text size 36' })).toBeVisible();
  await expect(page.getByTestId('progress')).toHaveText(before ?? '');
  await expect(textBox(page)).toBeEnabled();

  const saved = await downloadFrom(page, 'strings.xml');
  expect(new Map(fakeCore.readStrings('strings.xml', saved.bytes)).get(size)).toBe('36.000000');
  await automatic.click();
  await expect(row(page, text).getByRole('img', { name: 'Text size 36' })).toHaveCount(0);
});

test('lists a size without a text under the other values, by a readable name', async ({ page }) => {
  await startWithFakeCore(page);
  await startNew(page);
  await fromMenu(page, 'More', 'Show other values');
  await page.getByLabel('Search', { exact: true }).fill('PointSize');
  const first = page.locator('.editor-row').first();
  await expect(first.locator('.editor-source')).toHaveText(/^Text size of /);
  await expect(first.locator('.editor-translation')).toHaveText(/^(Automatic|\d+)$/);
  await first.click();
  await expect(page.getByRole('spinbutton', { name: 'Text size' })).toBeVisible();
});

test('the text size of the list can be reset', async ({ page }) => {
  await startWithFakeCore(page);
  await startNew(page);
  const list = page.getByRole('grid', { name: 'Texts' });
  const size = () => list.evaluate((element) => getComputedStyle(element).fontSize);
  const before = await size();
  await list.focus();
  await page.keyboard.press('Control++');
  await page.keyboard.press('Control++');
  expect(await size()).not.toBe(before);
  await fromMenu(page, 'More', 'Reset the text size of the list');
  expect(await size()).toBe(before);
});
