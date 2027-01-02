import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { dropFiles } from './drop';
import { choose, completeSource, downloadFrom, openedFile, packFile, textFile } from './files';
import { startWithFakeCore } from './startWithFakeCore';
import { newTranslation } from './starting';
import { closeDetails, openDetails, setDetail } from './details';

// Long enough after the held back work has ended for a wrong result to have shown.
const SETTLE_MS = 800;

/** Holds back the English texts of `version` until the function returned is called. */
async function holdEnglish(page: Page, version: string): Promise<() => void> {
  let release = () => {};
  const released = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route(`**/${version}/EN-US.xml`, async (route) => {
    await released;
    await route.continue();
  });
  return release;
}

/** Holds back the reading of any own image until the function returned is called. */
async function holdImages(page: Page): Promise<() => Promise<void>> {
  await page.addInitScript(() => {
    const read = window.createImageBitmap.bind(window);
    const released = new Promise<void>((resolve) => {
      window.addEventListener('release-images', () => resolve(), { once: true });
    });
    window.createImageBitmap = async (image: ImageBitmapSource) => {
      await released;
      return read(image);
    };
  });
  return () =>
    page.evaluate(() => {
      window.dispatchEvent(new Event('release-images'));
    });
}

async function ownImage(page: Page) {
  const png = await page.evaluate(() => document.createElement('canvas').toDataURL('image/png').split(',')[1] ?? '');
  return { name: 'photo.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64') };
}

async function start(page: Page, version: string) {
  // The start screen may still be shown, or the translation that was asked for before.
  const back = page.getByRole('button', { name: 'Back to all translations' });
  if (await back.isVisible()) {
    await back.click();
  }
  await newTranslation(page, version);
}

test('a slow load does not replace what was opened after it', async ({ page }) => {
  const releaseEnglish = await holdEnglish(page, '0.6');
  await startWithFakeCore(page);
  await start(page, '0.6');
  await start(page, '0.7');
  await expect(page.locator('#details input[name="version"]')).toHaveValue('0.7');
  releaseEnglish();
  await page.waitForTimeout(SETTLE_MS);
  await expect(page.locator('#details input[name="version"]')).toHaveValue('0.7');
});

test('a broken file does not cancel a load that is still running', async ({ page }) => {
  const releaseEnglish = await holdEnglish(page, '0.6');
  await startWithFakeCore(page);
  await start(page, '0.6');
  await choose(page, textFile('broken.xzp', 'rubbish'));
  await expect(page.getByRole('status')).toContainText('broken.xzp');
  releaseEnglish();
  await expect(page.locator('#details input[name="version"]')).toHaveValue('0.6');
});

test('a broken file leaves the open question working', async ({ page }) => {
  await startWithFakeCore(page);
  await choose(page, packFile('first.xzp', await completeSource()));
  await setDetail(page, 'Translator', 'Nils');
  await choose(page, packFile('second.xzp', await completeSource()));
  await dropFiles(page, 'body', [textFile('broken.xzp', 'rubbish')]);
  await expect(page.getByRole('status')).toContainText('broken.xzp');
  await page.getByRole('button', { name: 'Open it' }).click();
  await expect(openedFile(page)).toHaveAttribute('title', 'second.xzp');
});

test('a slow own image does not replace a flag chosen after it', async ({ page }) => {
  const releaseImages = await holdImages(page);
  await startWithFakeCore(page);
  await start(page, '0.7');
  await openDetails(page);
  await page.getByLabel('Or use your own image').setInputFiles(await ownImage(page));
  await page.getByRole('button', { name: 'Sweden' }).click();
  await expect(page.getByAltText('Chosen flag')).toBeVisible();
  await closeDetails(page);
  const before = await downloadFrom(page, 'flag.png');
  await releaseImages();
  await page.waitForTimeout(SETTLE_MS);
  const after = await downloadFrom(page, 'flag.png');
  expect(after.bytes.equals(before.bytes)).toBeTruthy();
});

test('a slow own image is not put on the next translation', async ({ page }) => {
  const releaseImages = await holdImages(page);
  await startWithFakeCore(page);
  await start(page, '0.7');
  await openDetails(page);
  await page.getByLabel('Or use your own image').setInputFiles(await ownImage(page));
  await closeDetails(page);
  await start(page, '0.6');
  await expect(page.locator('#details input[name="version"]')).toHaveValue('0.6');
  await releaseImages();
  await page.waitForTimeout(SETTLE_MS);
  // The flag is only ever visible in the details.
  await openDetails(page);
  await expect(page.getByLabel('Or use your own image')).toBeVisible();
  await expect(page.getByAltText('Chosen flag')).toBeHidden();
});

test('a picture dropped on the own image field chooses the flag', async ({ page }) => {
  await startWithFakeCore(page);
  await start(page, '0.7');
  await openDetails(page);
  await dropFiles(page, '#flag-file', [await ownImage(page)]);
  await expect(page.getByAltText('Chosen flag')).toBeVisible();
});

test('warns before the page is left only with unsaved work', async ({ page }) => {
  // Writing fails, so that the change stays unkept however long the test takes.
  await page.addInitScript(() => {
    IDBObjectStore.prototype.put = () => {
      throw new DOMException('full for the test', 'QuotaExceededError');
    };
  });
  await startWithFakeCore(page);
  const warns = () =>
    page.evaluate(() => {
      const event = new Event('beforeunload', { cancelable: true });
      window.dispatchEvent(event);
      return event.defaultPrevented;
    });
  await start(page, '0.7');
  await expect(page.locator('#workspace')).toBeVisible();
  expect(await warns()).toBeFalsy();
  await setDetail(page, 'Translator', 'Nils');
  expect(await warns()).toBeTruthy();
});
