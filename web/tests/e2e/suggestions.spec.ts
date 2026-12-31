import { expect, test, type Page } from '@playwright/test';
import { row, textBox, translatableNames } from './editorHelpers';
import { choose, completeSource, packFile } from './files';
import { fromMenu } from './menus';
import { startWithFakeCore } from './startWithFakeCore';

const NAME = 'Aurora_FileManager.FileManager.FileManagerTabScene.Tab1.BackButton.Text';
const PANEL = 'Another translation';

/** A pack of a translation by one translator, with `wording` for the text the tests look at. */
async function pack(language: string, code: string, wording: string) {
  const source = await completeSource();
  const details = { ...source.details, language, displayName: language, code, translator: 'saywaking' };
  const strings = source.strings.map(([name, text]): [string, string] => [name, name === NAME ? wording : text]);
  return packFile(`${code}.xzp`, { ...source, details, strings });
}

async function translateFirst(page: Page, text: string) {
  await expect(page.getByTestId('progress')).toContainText(' left');
  const [name = ''] = await translatableNames();
  await row(page, name).click();
  await textBox(page).fill(text);
}

/** Two kept translations, the second one open. */
async function keepTwo(page: Page) {
  await startWithFakeCore(page);
  await choose(page, await pack('German', 'de-DE', 'Zurueck'));
  // Only work with a change of its own is kept.
  await translateFirst(page, 'something of my own');
  await expect(page.getByTestId('kept')).toBeVisible();
  await page.getByRole('button', { name: 'Back to all translations' }).click();
  await choose(page, await pack('Turkish', 'tr-TR', 'Geri'));
  // The first has changes that are not saved as files, so the page asks.
  await page.getByRole('button', { name: 'Open it' }).click();
  await expect(page.getByRole('heading', { name: /^Turkish/ })).toBeVisible();
  await expect(page.getByTestId('progress')).toContainText(' left');
  await page.getByLabel('Search', { exact: true }).fill(NAME);
  await row(page, NAME).click();
}

const panel = (page: Page) => page.getByRole('group', { name: PANEL });

test('shows the other translation, and takes it over without marking it finished', async ({ page }) => {
  await keepTwo(page);
  await expect(panel(page)).toContainText('In German');
  await expect(panel(page)).toContainText('Zurueck');
  const source = panel(page).getByRole('combobox');
  await expect(source.locator('option:checked')).toHaveText(/^Automatic \(German by saywaking, /);
  const state = await page.locator('[data-part="state"]').textContent();
  await panel(page).getByRole('button', { name: 'Use it' }).click();
  await expect(textBox(page)).toHaveValue('Zurueck');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.locator('[data-part="state"]')).toHaveText(state ?? '');
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(textBox(page)).toHaveValue('Geri');
});

test('remembers that none is wanted, and follows the setting again', async ({ page }) => {
  await keepTwo(page);
  const source = panel(page).getByRole('combobox');
  await source.selectOption('none');
  await expect(panel(page).getByRole('button', { name: 'Use it' })).toHaveCount(0);
  await fromMenu(page, 'More', 'My other languages, same version');
  // Kept, so that the reload returns to it.
  await textBox(page).fill('Geri don');
  await expect(page.getByTestId('kept')).toBeVisible();
  await page.reload();
  await page.getByLabel('Search', { exact: true }).fill(NAME);
  await row(page, NAME).click();
  await expect(source).toHaveValue('none');
  await source.selectOption('');
  await expect(panel(page)).toContainText('Zurueck');
});

test('is absent when there is no other translation', async ({ page }) => {
  await startWithFakeCore(page);
  await choose(page, await pack('German', 'de-DE', 'Zurueck'));
  await expect(page.getByTestId('progress')).toContainText(' left');
  await page.getByLabel('Search', { exact: true }).fill(NAME);
  await row(page, NAME).click();
  await expect(textBox(page)).toHaveValue('Zurueck');
  await expect(panel(page)).toBeHidden();
});

/** Those of this computer, and wide ones, which take more lines. */
const LETTERS = ['system-ui', 'Verdana, "DejaVu Sans"'];

async function useLetters(page: Page, letters: string): Promise<void> {
  await page.addStyleTag({ content: `body { font-family: ${letters}; }` });
}

test('says that a download failed, and tries again', async ({ page }) => {
  let answer = false;
  const details = { ...(await completeSource()).details, language: 'German', translator: 'saywaking', code: 'de-DE' };
  await page.route('**/translations.json', (route) =>
    route.fulfill({
      json: { usuallySame: {}, translations: [{ version: '0.6', folder: 'de-DE_saywaking', file: 'de-DE_saywaking.xzp', details: { ...details, version: '0.6' } }] },
    }),
  );
  const source = await completeSource();
  const strings = source.strings.map(([name, text]): [string, string] => [name, name === NAME ? 'Zurueck' : text]);
  await page.route('**/0.6/de-DE_saywaking.xzp', async (route) => {
    if (!answer) {
      await route.abort();
      return;
    }
    await route.fulfill({ body: packFile('pack.xzp', { ...source, details: { ...details, version: '0.6' }, strings }).buffer });
  });
  await startWithFakeCore(page);
  await choose(page, await pack('German', 'de-DE', 'Zurueck'));
  await expect(page.getByTestId('progress')).toContainText(' left');
  await page.getByLabel('Search', { exact: true }).fill(NAME);
  await row(page, NAME).click();
  const again = panel(page).getByRole('button', { name: 'Try again' });
  await expect(again).toBeVisible();
  await expect(textBox(page)).toBeEditable();
  answer = true;
  await again.click();
  await expect(panel(page).getByRole('button', { name: 'Use it' })).toBeVisible();
});

for (const letters of LETTERS) {
  test(`keeps the text box and the button to go on in view at 1280 x 800, with letters of ${letters}`, async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await keepTwo(page);
    await useLetters(page, letters);
    await textBox(page).fill('Geri don');
    await expect(page.getByTestId('unsaved')).toBeVisible();
    await expect(panel(page)).toBeVisible();
    const next = page.locator('[data-action="next"]');
    for (const part of [textBox(page), next, panel(page)]) {
      await expect(part).toBeInViewport({ ratio: 1 });
    }
    const scrolls = await page
      .locator('.editor-detail')
      .evaluate((element) => element.scrollHeight - element.clientHeight);
    expect(scrolls).toBeLessThanOrEqual(0);
  });
}

test('a published translation in another language is not offered until it is opened', async ({ page }) => {
  const { details } = await completeSource();
  const french = { ...details, language: 'French', translator: 'NordSudTeam', code: 'fr-FR' };
  await page.route('**/translations.json', (route) =>
    route.fulfill({
      json: { usuallySame: {}, translations: [{ version: '0.7', folder: 'fr-FR_NordSudTeam', file: 'fr-FR_NordSudTeam.xzp', details: french }] },
    }),
  );
  await keepTwo(page);
  const source = panel(page).getByRole('combobox');
  await expect(source.locator('optgroup')).toHaveAttribute('label', 'Your other languages');
  await expect(source.locator('optgroup option')).toHaveText(['German by saywaking, 0.7']);
});

for (const letters of LETTERS) {
  test(`the other translation gets the free height, and nothing moves from one text to another, with letters of ${letters}`, async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 1000 });
    await keepTwo(page);
    await useLetters(page, letters);
    const size = page.locator('[data-part="size"]');
    const place = async () => [await panel(page).boundingBox(), await size.boundingBox()].map((box) => Math.round(box?.y ?? 0));
    const other = await panel(page).boundingBox();
    const under = await page.locator('.editor-extra').boundingBox();
    // Only the usual distance between two parts is left.
    expect((under?.y ?? 0) - (other?.y ?? 0) - (other?.height ?? 0)).toBeLessThanOrEqual(10);
    const before = await place();
    for (const name of ['Aurora_FileManager.FileManager.CommandMenu.ItemsText', NAME]) {
      await page.getByLabel('Search', { exact: true }).fill(name);
      await row(page, name).click();
      await expect(size).toBeVisible();
      expect(await place()).toEqual(before);
    }
  });
}
