import { expect, test } from '@playwright/test';
import { fakeCore } from '../fakeCore';
import { choose, completeSource, packFile, textFile } from './files';
import { startWithFakeCore } from './startWithFakeCore';
import { newTranslation } from './starting';
import { openDetails, setDetail } from './details';

const fewTexts = fakeCore.writeStrings([
  ['DynamicStrings.IDS_LOCALE_ID', 'sv-SE'],
  ['DynamicStrings.IDS_LOCALE_TEXT', 'svenska'],
  ['DynamicStrings.IDS_LOCALE_VERSION', '0.7'],
  ['DynamicStrings.IDS_LOCALE_TRANSLATIONBY', 'Sopor'],
]);

test.beforeEach(async ({ page }) => {
  await startWithFakeCore(page);
});

test('opens a strings file and fills in what its texts say', async ({ page }) => {
  await choose(page, textFile('strings.xml', fewTexts));
  await expect(page.getByLabel('Language code')).toHaveValue('sv-SE');
  await expect(page.getByLabel("Language's own name")).toHaveValue('svenska');
  await expect(page.locator('#details input[name="version"]')).toHaveValue('0.7');
  await expect(page.getByLabel('Folder name')).toHaveValue('sv-SE_Sopor');
  await expect(page.getByTestId('progress')).toContainText(' left');
});

test('an emptied folder name gets the suggestion again when the field is left', async ({ page }) => {
  await choose(page, textFile('strings.xml', fewTexts));
  await openDetails(page);
  const folder = page.getByLabel('Folder name');
  await folder.fill('mine');
  await folder.fill('');
  await expect(folder).toHaveValue('');
  await folder.blur();
  await expect(folder).toHaveValue('sv-SE_Sopor');
});

test('groups many missing texts and lets them be expanded', async ({ page }) => {
  await choose(page, textFile('strings.xml', fewTexts));
  await page.getByRole('button', { name: /^Problems/ }).click();
  const summary = page.locator('summary', { hasText: 'texts are missing' });
  await expect(summary).toBeVisible();
  const first = page.getByText('The text "Aurora_FileManager.FileManager.CommandMenu.ItemsText" is missing.');
  await expect(first).toBeHidden();
  await summary.click();
  await expect(first).toBeVisible();
});

test('a damaged file shows why and keeps the current work', async ({ page }) => {
  await choose(page, packFile('good.xzp', await completeSource()));
  await expect(page.getByLabel('Translator')).toHaveValue('Sopor');
  await choose(page, textFile('broken.xzp', 'rubbish'));
  await expect(page.getByRole('status')).toContainText('broken.xzp: this is not a language pack');
  await expect(page.getByLabel('Translator')).toHaveValue('Sopor');
  await choose(page, textFile('photo.png', 'x'));
  await expect(page.getByRole('status')).toContainText('photo.png: to use your own picture');
});

test('says so when there is no English for the version', async ({ page }) => {
  const xml = fakeCore.writeStrings([['DynamicStrings.IDS_LOCALE_VERSION', '9.9']]);
  await choose(page, textFile('old.xml', xml));
  await expect(page.getByRole('status')).toContainText('old.xml: There are no English texts for version 9.9.');
});

test('asks in the page before unsaved work is replaced', async ({ page }) => {
  page.on('dialog', () => {
    throw new Error('A browser dialog was opened.');
  });
  await choose(page, packFile('good.xzp', await completeSource()));
  await setDetail(page, 'Translator', 'Nils');
  await choose(page, textFile('strings.xml', fewTexts));
  const question = page.getByRole('dialog');
  await expect(question).toContainText('strings.xml');
  await question.getByRole('button', { name: 'Keep my work' }).click();
  await expect(question).toBeHidden();
  await expect(page.getByLabel('Translator')).toHaveValue('Nils');

  await choose(page, textFile('strings.xml', fewTexts));
  await page.keyboard.press('Escape');
  await expect(page.getByLabel('Translator')).toHaveValue('Nils');

  await choose(page, textFile('strings.xml', fewTexts));
  await question.getByRole('button', { name: 'Open it' }).click();
  await expect(page.getByLabel('Translator')).toHaveValue('Sopor');
});

test('opens a file dropped on the page', async ({ page }) => {
  const transfer = await page.evaluateHandle((content) => {
    const data = new DataTransfer();
    data.items.add(new File([content], 'dropped.xml'));
    return data;
  }, fewTexts);
  await page.dispatchEvent('body', 'dragover', { dataTransfer: transfer });
  await page.dispatchEvent('body', 'drop', { dataTransfer: transfer });
  await expect(page.getByLabel('Language code')).toHaveValue('sv-SE');
});

for (const version of ['0.7', '0.6']) {
  test(`starts a new translation for ${version}`, async ({ page }) => {
    await newTranslation(page, version);
    await expect(page.locator('#details input[name="version"]')).toHaveValue(version);
    await expect(page.getByLabel('Translator')).toHaveValue('');
  });
}
