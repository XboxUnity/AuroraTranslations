import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { englishTexts } from './files';
import { openWith, row, startNew, textBox, translatableNames } from './editorHelpers';
import { startWithFakeCore } from './startWithFakeCore';

const box = (page: Page, name: string) => row(page, name).getByRole('checkbox', { name: 'Finished' });
const undo = (page: Page) => page.getByRole('button', { name: 'Undo', exact: true });
const sameForAll = (page: Page) => page.locator('[data-action="same"]');

/** The rows whose English is `wording`, in file order. */
async function withEnglish(wording: string): Promise<string[]> {
  const english = new Map(await englishTexts());
  return (await translatableNames()).filter((name) => english.get(name) === wording);
}

test('the box in a row marks and unmarks it without choosing it', async ({ page }) => {
  await startWithFakeCore(page);
  await startNew(page);
  const [first = '', second = ''] = await translatableNames();
  await row(page, first).click();
  await expect(box(page, second)).not.toBeChecked();
  await box(page, second).click();
  await expect(box(page, second)).toBeChecked();
  await expect(row(page, first)).toHaveAttribute('aria-selected', 'true');
  await expect(row(page, second)).toHaveAttribute('aria-selected', 'false');
  await expect(page.getByTestId('selected')).toHaveText('');
  await box(page, second).click();
  await expect(box(page, second)).not.toBeChecked();
});

test('marks every text with the same English at once, and takes it back', async ({ page }) => {
  const names = await withEnglish('System');
  expect(names.length).toBeGreaterThan(2);
  const [first = '', translated = ''] = names;
  await startWithFakeCore(page);
  await openWith(page, []);
  await row(page, translated).click();
  await textBox(page).fill('Konsolen');
  // Only these are listed, since a row far down is not in the page.
  await page.getByLabel('Search', { exact: true }).fill('System');
  await row(page, first).click();
  const rest = names.length - 1;
  await expect(sameForAll(page)).toHaveText(`Same for all ${rest} "System"`);
  await sameForAll(page).click();
  await expect(page.getByRole('status').filter({ hasText: 'marked finished' })).toHaveText(
    `${rest} texts were marked finished.`,
  );
  for (const name of names.filter((name) => name !== translated)) {
    await expect(box(page, name)).toBeChecked();
  }
  await expect(box(page, translated)).not.toBeChecked();
  await expect(sameForAll(page)).toBeHidden();
  await undo(page).click();
  await expect(box(page, first)).not.toBeChecked();
  await expect(sameForAll(page)).toHaveText(`Same for all ${rest} "System"`);
});
