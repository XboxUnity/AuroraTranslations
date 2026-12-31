import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { fakeCore } from '../fakeCore';
import { openWith, progress, row, textBox, translatableNames } from './editorHelpers';
import { englishTexts, textFile } from './files';
import { startWithFakeCore } from './startWithFakeCore';
import { fromMenu } from './menus';

const ADDED = 'DynamicStrings.IDS_SOMETHING_NEW';

test.beforeEach(async ({ page }) => {
  await startWithFakeCore(page);
});

/** The English with one text dropped, one reworded, one turned into a number and one added. */
async function newerEnglish(dropped: string, reworded: string, hidden: string): Promise<[string, string][]> {
  const english = await englishTexts();
  const newer = english
    .filter(([name]) => name !== dropped)
    .map(([name, text]): [string, string] => {
      if (name === reworded) {
        return [name, 'Reworded'];
      }
      if (name === hidden) {
        return [name, '12'];
      }
      return [name, text];
    });
  return [...newer, [ADDED, 'Something new']];
}

async function chooseEnglish(page: Page, strings: [string, string][]): Promise<void> {
  const file = textFile('EN-US.xml', fakeCore.writeStrings(strings));
  await page.getByTestId('english-input').setInputFiles(file);
}

test('shows what a newer English changes before loading it, and can be undone', async ({ page }) => {
  const [dropped = '', reworded = '', hidden = ''] = await translatableNames();
  await openWith(page, [
    [dropped, 'borttagen'],
    [reworded, 'ändrad'],
  ]);
  const before = (await progress(page).textContent()) ?? '';
  await chooseEnglish(page, await newerEnglish(dropped, reworded, hidden));
  const dialog = page.getByRole('dialog');
  await expect(dialog).toContainText('1 added, 2 changed, 1 dropped');
  await expect(dialog).toContainText(`${dropped}: borttagen`);
  await expect(dialog).toContainText(hidden);
  await expect(row(page, dropped)).toBeVisible();
  await dialog.getByRole('button', { name: 'Load it' }).click();

  await expect(row(page, dropped)).toHaveCount(0);
  await expect(row(page, hidden)).toHaveCount(0);
  await expect(row(page, reworded)).toContainText('Reworded');
  await expect(row(page, reworded)).toContainText('ändrad');
  await page.getByRole('searchbox', { name: 'Search', exact: true }).fill(ADDED);
  await expect(row(page, ADDED)).toContainText('new');
  await page.getByRole('searchbox', { name: 'Search', exact: true }).fill('');

  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(progress(page)).toHaveText(before);
  await expect(row(page, dropped)).toContainText('borttagen');
  await expect(row(page, hidden)).toBeVisible();
});

test('refuses English for another version unless that is confirmed', async ({ page }) => {
  const [first = ''] = await translatableNames();
  await openWith(page, []);
  const other = (await englishTexts()).map(([name, text]): [string, string] => {
    if (name === 'DynamicStrings.IDS_LOCALE_VERSION') {
      return [name, '0.8'];
    }
    if (name === first) {
      return [name, 'Reworded'];
    }
    return [name, text];
  });
  await chooseEnglish(page, other);
  const dialog = page.getByRole('dialog');
  await expect(dialog).toContainText('is for Aurora 0.8');
  const load = dialog.getByRole('button', { name: 'Load it' });
  await expect(load).toBeDisabled();
  await dialog.getByRole('checkbox').check();
  await load.click();
  await expect(row(page, first)).toContainText('Reworded');
  // The translation keeps its own version, so nothing Aurora would refuse comes of it.
  await expect(page.getByText('The version text must be 0.7.')).toHaveCount(0);
});

test('loads the published English for the version', async ({ page }) => {
  const [dropped = '', reworded = '', hidden = ''] = await translatableNames();
  await openWith(page, []);
  const newer = fakeCore.writeStrings(await newerEnglish(dropped, reworded, hidden));
  await page.route(/\/0\.7\/EN-US\.xml/, (route) => route.fulfill({ contentType: 'application/xml', body: newer }));
  await fromMenu(page, 'More', 'The latest published');
  await page.getByRole('dialog').getByRole('button', { name: 'Load it' }).click();
  await row(page, reworded).click();
  await expect(textBox(page)).toHaveValue('Reworded');
});

test('says why an English file cannot be read', async ({ page }) => {
  await openWith(page, []);
  await page.getByTestId('english-input').setInputFiles(textFile('wrong.xml', 'rubbish'));
  await expect(page.getByRole('status')).toContainText('wrong.xml: the texts cannot be read');
});
