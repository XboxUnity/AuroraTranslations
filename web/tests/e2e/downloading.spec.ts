import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { fakeCore } from '../fakeCore';
import { choose, completeSource, downloadFrom, openedFile, packFile, textFile } from './files';
import { startWithFakeCore } from './startWithFakeCore';
import { newTranslation } from './starting';
import { row, textBox, translatableNames } from './editorHelpers';
import { closeDetails, openDetails, setDetail } from './details';

const PACK_BUTTON = 'Language pack (.xzp)';
const PNG_WIDTH_OFFSET = 16;
const PNG_HEIGHT_OFFSET = 20;
const FLAG_SIZE = 64;

test.beforeEach(async ({ page }) => {
  await startWithFakeCore(page);
});

async function startNew(page: Page) {
  await newTranslation(page);
  await setDetail(page, 'Language (in English)', 'Swedish');
  await setDetail(page, "Language's own name", 'svenska');
  await setDetail(page, 'Language code', 'sv-SE');
  await setDetail(page, 'Translator', 'Göran Å');
}

async function pickSweden(page: Page) {
  await openDetails(page);
  await page.getByLabel('Search flags').fill('swe');
  await page.getByRole('button', { name: 'Sweden' }).click();
  await closeDetails(page);
}

function expectFlagSize(png: Buffer) {
  expect([png.readUInt32BE(PNG_WIDTH_OFFSET), png.readUInt32BE(PNG_HEIGHT_OFFSET)]).toEqual([FLAG_SIZE, FLAG_SIZE]);
}

test('errors block the pack until they are fixed, warnings do not', async ({ page }) => {
  await startNew(page);
  await expect(page.getByTestId('problem-count')).toHaveText('1 error, 0 warnings');
  await expect(page.locator('#download-pack')).toBeDisabled();
  await pickSweden(page);
  await expect(page.getByTestId('problem-count')).toHaveText('No problems');

  const { download, bytes } = await downloadFrom(page, PACK_BUTTON);
  expect(download.suggestedFilename()).toBe('sv-SE_GoranA.xzp');
  const noEnglish = null;
  const pack = fakeCore.openPack('out.xzp', bytes, noEnglish);
  expect(pack.details.translator).toBe('Göran Å');
  expectFlagSize(Buffer.from(pack.flag));

  const source = await completeSource();
  source.strings = source.strings.map(([name, text]) => {
    if (name === 'DynamicStrings.IDS_LOCALE_TEXT') {
      return [name, ''];
    }
    return [name, text];
  });
  await choose(page, packFile('warned.xzp', source));
  await page.getByRole('button', { name: 'Open it' }).click();
  await expect(page.getByTestId('problem-count')).toHaveText('0 errors, 1 warning');
  await expect(page.locator('#download-pack')).toBeEnabled();
});

test('source files can be saved with errors, and then nothing is unsaved', async ({ page }) => {
  await startNew(page);
  await expect(page.getByTestId('unsaved')).toBeVisible();
  const strings = await downloadFrom(page, 'strings.xml');
  expect(strings.download.suggestedFilename()).toBe('strings.xml');
  expect(fakeCore.readStrings('strings.xml', strings.bytes).length).toBeGreaterThan(0);
  const details = await downloadFrom(page, 'details.json');
  expect(JSON.parse(details.bytes.toString('utf8'))).toEqual({
    language: 'Swedish',
    displayName: 'svenska',
    code: 'sv-SE',
    translator: 'Göran Å',
    version: '0.7',
  });
  await expect(page.getByTestId('unsaved')).toBeHidden();
  await expect(page.locator('[data-save="flag.png"]')).toBeDisabled();
  await choose(page, textFile('again.xml', strings.bytes.toString('utf8')));
  await expect(page.getByRole('dialog')).toBeHidden();
  await expect(page.getByLabel('Translator')).toHaveValue('');
});

test('saves the source files as one zip, which opens again as it was', async ({ page }) => {
  await startNew(page);
  await expect(page.getByTestId('unsaved')).toBeVisible();
  const zip = await downloadFrom(page, 'Source files (.zip)');
  expect(zip.download.suggestedFilename()).toBe(`${await page.getByLabel('Folder name').inputValue()}.zip`);
  await expect(page.getByTestId('unsaved')).toBeHidden();
  // The same bytes as the single files.
  const files = fakeCore.readSourceZip('a.zip', zip.bytes);
  const strings = await downloadFrom(page, 'strings.xml');
  const details = await downloadFrom(page, 'details.json');
  expect(Buffer.from(files.strings).equals(strings.bytes)).toBe(true);
  expect(Buffer.from(files.details ?? []).equals(details.bytes)).toBe(true);

  await setDetail(page, 'Translator', 'someone else');
  await choose(page, { name: 'mine.zip', mimeType: 'application/zip', buffer: Buffer.from(zip.bytes) });
  await page.getByRole('button', { name: 'Open it' }).click();
  await expect(openedFile(page)).toHaveAttribute('title', 'mine.zip');
  await expect(page.getByLabel('Translator')).toHaveValue('Göran Å');
});

test('takes an own image as the flag, scaled to fit', async ({ page }) => {
  await startNew(page);
  const wide = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 300;
    canvas.height = 100;
    return canvas.toDataURL('image/png').split(',')[1] ?? '';
  });
  await openDetails(page);
  await page.getByLabel('Or use your own image').setInputFiles({
    name: 'wide.png',
    mimeType: 'image/png',
    buffer: Buffer.from(wide, 'base64'),
  });
  await expect(page.getByAltText('Chosen flag')).toBeVisible();
  await closeDetails(page);
  const flag = await downloadFrom(page, 'flag.png');
  expectFlagSize(flag.bytes);
});

test('says so when the own image cannot be read', async ({ page }) => {
  await startNew(page);
  await page.getByLabel('Or use your own image').setInputFiles(textFile('nonsense.png', 'nonsense'));
  await expect(page.getByRole('status')).toContainText('nonsense.png: this image cannot be read');
});

test('a failing build shows why', async ({ page }) => {
  await page.route(/\/tests\/fakeCore\.ts/, async (route) => {
    const response = await route.fetch();
    const body = (await response.text()).replace('buildPack: encodePack', 'buildPack() { throw new Error("A.b: too long"); }');
    await route.fulfill({ response, body });
  });
  await page.reload();
  await choose(page, packFile('good.xzp', await completeSource()));
  await page.getByRole('button', { name: 'Export', exact: true }).click();
  await page.getByRole('button', { name: PACK_BUTTON }).click();
  await expect(page.getByRole('status')).toContainText('A.b: too long');
});

test('the source files can be exported when the message about them is closed, and from the start', async ({ page }) => {
  await choose(page, packFile('good.xzp', await completeSource()));
  await expect(page.getByTestId('progress')).toContainText(' left');
  const [name = ''] = await translatableNames();
  await row(page, name).click();
  await textBox(page).fill('ett');
  await page.getByRole('button', { name: 'Hide this message' }).click();
  await expect(page.getByTestId('unsaved')).toBeHidden();
  const fromTheMenu = await downloadFrom(page, 'Source files (.zip)');
  expect(fromTheMenu.download.suggestedFilename()).toMatch(/\.zip$/);
  await expect(page.getByTestId('kept')).toBeVisible();

  const fromTheCard = async (start: Page) => {
    const waiting = start.waitForEvent('download');
    await start.getByRole('button', { name: /^Export the source files of / }).click();
    const download = await waiting;
    expect(download.suggestedFilename()).toBe(fromTheMenu.download.suggestedFilename());
    return readFile(await download.path());
  };
  await page.getByRole('button', { name: 'Back to all translations' }).click();
  expect(await fromTheCard(page)).toEqual(fromTheMenu.bytes);
  // Also when none is open.
  const later = await page.context().newPage();
  await startWithFakeCore(later);
  expect(await fromTheCard(later)).toEqual(fromTheMenu.bytes);
});
