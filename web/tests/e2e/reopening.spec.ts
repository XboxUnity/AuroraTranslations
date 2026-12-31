import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { dropFiles } from './drop';
import { downloadFrom, openedFile } from './files';
import { startWithFakeCore } from './startWithFakeCore';
import { newTranslation } from './starting';
import { closeDetails, openDetails, setDetail } from './details';

const SAVED = ['strings.xml', 'details.json', 'flag.png'];

test.beforeEach(async ({ page }) => {
  await startWithFakeCore(page);
});

async function startNew(page: Page) {
  await newTranslation(page);
  await setDetail(page, 'Language (in English)', 'Swedish');
  await setDetail(page, "Language's own name", 'svenska');
  await setDetail(page, 'Language code', 'sv-SE');
  await setDetail(page, 'Translator', 'Sopor');
  await openDetails(page);
  await page.getByRole('button', { name: 'Sweden' }).click();
  await expect(page.getByAltText('Chosen flag')).toBeVisible();
  await closeDetails(page);
}

async function saveAll(page: Page) {
  const files = [];
  for (const name of SAVED) {
    const { bytes } = await downloadFrom(page, name);
    files.push({ name, mimeType: 'application/octet-stream', buffer: bytes });
  }
  return files;
}

async function expectRestored(page: Page) {
  await expect(page.getByLabel('Language (in English)')).toHaveValue('Swedish');
  await expect(page.getByLabel('Translator')).toHaveValue('Sopor');
  await expect(page.getByAltText('Chosen flag')).not.toHaveAttribute('hidden');
  await expect(page.getByTestId('problem-count')).toHaveText('No problems');
}

test('the saved files open again, chosen together', async ({ page }) => {
  await startNew(page);
  const files = await saveAll(page);
  await page.reload();
  await page.getByTestId('open-input').setInputFiles(files);
  await expectRestored(page);
  await expect(page.locator('#workspace')).toHaveAttribute('data-unsaved', 'false');
  const flag = await downloadFrom(page, 'flag.png');
  expect(flag.bytes.equals(files[2]?.buffer ?? Buffer.alloc(0))).toBeTruthy();
});

test('the saved files open again, dropped together', async ({ page }) => {
  await startNew(page);
  const files = await saveAll(page);
  await page.reload();
  await dropFiles(page, 'body', files);
  await expectRestored(page);
});

test('details and flag alone are added to the open translation', async ({ page }) => {
  await startNew(page);
  const [strings, details, flag] = await saveAll(page);
  await page.reload();
  await page.getByTestId('open-input').setInputFiles([strings!]);
  await expect(openedFile(page)).toHaveAttribute('title', 'strings.xml');
  await expect(page.getByLabel('Language (in English)')).toHaveValue('');
  await page.getByTestId('open-input').setInputFiles([details!, flag!]);
  await expectRestored(page);
  await expect(page.getByRole('dialog')).toBeHidden();
});

test('asks before details replace what was entered', async ({ page }) => {
  await startNew(page);
  const [, details] = await saveAll(page);
  await setDetail(page, 'Translator', 'Nils');
  await page.getByTestId('open-input').setInputFiles([details!]);
  await expect(page.getByRole('dialog')).toContainText('details.json');
  await page.getByRole('button', { name: 'Keep my work' }).click();
  await expect(page.getByLabel('Translator')).toHaveValue('Nils');
  await page.getByTestId('open-input').setInputFiles([details!]);
  await page.getByRole('button', { name: 'Replace them' }).click();
  await expect(page.getByLabel('Translator')).toHaveValue('Sopor');
});

test('says what is wrong with a details file and keeps the work', async ({ page }) => {
  await startNew(page);
  const [, details] = await saveAll(page);
  const other = details!.buffer.toString('utf8').replace('"0.7"', '"0.6"');
  await page.getByTestId('open-input').setInputFiles([{ ...details!, buffer: Buffer.from(other) }]);
  await expect(page.getByRole('status')).toContainText('it is for Aurora 0.6, but the texts are for Aurora 0.7');
  await expect(page.locator('#details input[name="version"]')).toHaveValue('0.7');
});

test('details without a translation say to open the texts too', async ({ page }) => {
  await page.getByTestId('open-input').setInputFiles({ name: 'details.json', mimeType: 'text/plain', buffer: Buffer.from('{}') });
  await expect(page.getByRole('status')).toContainText('strings.xml');
});
