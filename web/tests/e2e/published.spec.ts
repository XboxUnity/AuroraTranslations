import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { choose, completeSource, packFile } from './files';
import { startWithFakeCore } from './startWithFakeCore';
import { newTranslation } from './starting';
import { setDetail } from './details';

const swedish = { language: 'Swedish', displayName: 'svenska', code: 'sv-SE', translator: 'Sopor', version: '0.7' };
const hebrew = { language: 'Hebrew', displayName: 'עברית', code: 'he-IL', translator: 'JustMoon', version: '0.7' };

async function publish(page: Page) {
  const list = [swedish, hebrew].map((details) => ({
    version: details.version,
    folder: `${details.code}_${details.translator}`,
    file: `${details.code}_${details.translator}.xzp`,
    details,
  }));
  await page.route('**/translations.json', (route) => route.fulfill({ json: { usuallySame: {}, translations: list } }));
  for (const details of [swedish, hebrew]) {
    const source = { ...(await completeSource()), details };
    const { buffer } = packFile('pack.xzp', source);
    await page.route(`**/0.7/${details.code}_${details.translator}.xzp`, (route) => route.fulfill({ body: buffer }));
  }
}

const table = (page: Page) => page.getByRole('list', { name: 'Published translations' });
const choice = (page: Page) => page.locator('#published-version');

test('lists the translations of the chosen version, with flags and a search', async ({ page }) => {
  await publish(page);
  await startWithFakeCore(page);
  // The latest version is chosen from the start.
  await expect(choice(page)).toHaveValue('0.7');
  await expect(choice(page).locator('option').first()).toHaveText('0.7 (latest)');
  await expect(table(page).getByRole('listitem')).toHaveCount(2);
  await expect(table(page).getByRole('listitem').filter({ hasText: 'Hebrew' })).toContainText('JustMoon');
  await expect(table(page).locator('img').first()).toHaveAttribute('src', /^blob:/);
  await page.getByLabel('Search translations').fill('sopor');
  await expect(table(page).getByRole('listitem')).toHaveCount(1);
  await page.getByLabel('Search translations').fill('klingon');
  await expect(page.getByText('No translation matches.')).toBeVisible();
  await choice(page).selectOption('0.6');
  await expect(page.getByText('Nothing is published for Aurora 0.6 yet.')).toBeVisible();
  await expect(page.getByText('You can still open a file made for it.').filter({ visible: true })).toHaveCount(1);
});

test('continues one, and credits both when someone else does', async ({ page }) => {
  await publish(page);
  await startWithFakeCore(page);
  await choice(page).selectOption('0.7');
  await table(page).getByRole('button', { name: 'Swedish' }).click();
  await expect(page.getByLabel('Translator', { exact: true })).toHaveValue('Sopor');
  await expect(page.getByLabel('Folder name')).toHaveValue('sv-SE_Sopor');
  await expect(page.getByTestId('published-note')).toContainText('If that is you');
  await setDetail(page, 'Translator', 'Nils');
  await expect(page.getByLabel('Name shown in Aurora (optional)')).toHaveValue('Nils, Sopor');
  await expect(page.getByLabel('Folder name')).toHaveValue('sv-SE_Nils');
  await expect(page.getByTestId('published-note')).toContainText('Sopor stays credited');
  // It stays so when the work is continued from the browser.
  await expect(page.getByTestId('kept')).toBeVisible();
  await page.reload();
  await expect(page.getByLabel('Translator', { exact: true })).toHaveValue('Nils');
  await setDetail(page, 'Translator', 'Sopor');
  await expect(page.getByLabel('Name shown in Aurora (optional)')).toHaveValue('');
});

test('says plainly when there is no list, and stays usable', async ({ page }) => {
  await startWithFakeCore(page);
  await expect(page.getByText('The list of published translations is not available here.')).toBeVisible();
  await newTranslation(page);
  await expect(page.getByTestId('progress')).toBeVisible();
});

test('writes right to left in a right-to-left language only', async ({ page }) => {
  await startWithFakeCore(page);
  const source = await completeSource();
  await choose(page, packFile('a.xzp', source));
  const box = page.getByRole('textbox', { name: /^Translation/ });
  const cell = page.locator('.editor-row .editor-translation').first();
  await page.locator('.editor-row').first().click();
  await expect(box).toHaveAttribute('dir', 'auto');
  await expect(cell).toHaveAttribute('dir', 'auto');
  await setDetail(page, 'Language code', 'ar');
  await box.fill('مرحبا');
  await expect(box).toHaveAttribute('dir', 'rtl');
  await expect(cell).toHaveAttribute('dir', 'rtl');
  await expect(page.locator('.editor-row .editor-source').first()).toHaveAttribute('dir', 'ltr');
});

test('keeps a text without right-to-left letters left to right, and follows the typing', async ({ page }) => {
  await startWithFakeCore(page);
  await choose(page, packFile('a.xzp', await completeSource()));
  await setDetail(page, 'Language code', 'he-IL');
  const first = page.locator('.editor-row').first();
  const cell = first.locator('.editor-translation');
  await first.click();
  const box = page.getByRole('textbox', { name: /^Translation/ });
  // Still the English.
  await expect(box).toHaveAttribute('dir', 'ltr');
  await expect(cell).toHaveAttribute('dir', 'ltr');
  await box.fill('');
  await expect(box).toHaveAttribute('dir', 'rtl');
  await box.pressSequentially('ab');
  await expect(box).toHaveAttribute('dir', 'ltr');
  await box.press('ArrowLeft');
  await box.pressSequentially('ש');
  await expect(box).toHaveAttribute('dir', 'rtl');
  await expect(cell).toHaveAttribute('dir', 'rtl');
  // The cursor stayed where it was.
  await box.pressSequentially('ם');
  await expect(box).toHaveValue('aשםb');
  await setDetail(page, 'Language code', 'sv-SE');
  await expect(box).toHaveAttribute('dir', 'auto');
});

test('names each button with language and translator, and says how many match', async ({ page }) => {
  await publish(page);
  await startWithFakeCore(page);
  await choice(page).selectOption('0.7');
  await expect(table(page).getByRole('button', { name: 'Swedish by Sopor: Work on it', exact: true })).toBeVisible();
  const count = page.locator('#published-count');
  await expect(count).toHaveAttribute('aria-live', 'polite');
  await expect(count).toHaveText('2 translations match.');
  await page.getByLabel('Search translations').fill('sopor');
  await expect(count).toHaveText('1 translation matches.');
  await page.getByLabel('Search translations').fill('klingon');
  await expect(count).toHaveText('No translation matches.');
  await expect(count).toBeInViewport();
  await choice(page).selectOption('0.6');
  await expect(count).toHaveText('');
});

test('loads the list again when the translator goes back to it', async ({ page }) => {
  await publish(page);
  await startWithFakeCore(page);
  await expect(table(page).getByRole('listitem')).toHaveCount(2);
  await page.getByLabel('Search translations').fill('o');

  // Published since the list was loaded.
  const norwegian = { ...swedish, language: 'Norwegian', displayName: 'norsk', code: 'nb-NO', translator: 'Ola' };
  await page.route('**/translations.json', (route) =>
    route.fulfill({
      json: { usuallySame: {}, translations: [{ version: '0.7', folder: 'nb-NO_Ola', file: 'nb-NO_Ola.xzp', details: norwegian }] },
    }),
  );
  await newTranslation(page);
  await expect(page.getByTestId('progress')).toBeVisible();
  await expect(table(page)).not.toBeInViewport();
  await page.getByRole('button', { name: 'Back to all translations' }).click();
  await expect(table(page).getByRole('button', { name: 'Norwegian by Ola' })).toBeVisible();
  // What was searched for stays.
  await expect(page.getByLabel('Search translations')).toHaveValue('o');

  await page.route('**/translations.json', (route) => route.abort());
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  await expect(page.getByText('it may be out of date')).toBeVisible();
  await expect(table(page).getByRole('button', { name: 'Norwegian by Ola' })).toBeVisible();
});

test('opened files of a published translation get its folder, also when the list comes late', async ({ page }) => {
  await publish(page);
  const listed = { version: '0.7', folder: 'sv-SE_Original', file: 'sv-SE_Original.xzp', details: swedish };
  let release = () => {};
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route('**/translations.json', async (route) => {
    await held;
    await route.fulfill({ json: { usuallySame: {}, translations: [listed] } });
  });
  await startWithFakeCore(page);
  await choose(page, packFile('mine.xzp', await completeSource()));
  await expect(page.getByLabel('Folder name')).toHaveValue('sv-SE_Sopor');
  release();
  await expect(page.getByLabel('Folder name')).toHaveValue('sv-SE_Original');
  await expect(page.getByTestId('published-note')).toContainText('If that is you');
  // Nothing was changed by the translator, so there is nothing to keep or save.
  await expect(page.locator('#workspace')).toHaveAttribute('data-unsaved', 'false');
  await page.locator('.editor-row').first().click();
  await page.keyboard.press('Control+s');
  await expect(page.getByRole('status')).toContainText('Nothing has been changed yet');
});

/** One translation for each way of installing: a zip before 0.3, a pack, and a pack the downloader serves. */
async function publishEveryKind(page: Page) {
  const list = [
    { version: '0.1', file: 'sv-SE_Sopor.zip' },
    { version: '0.5', file: 'sv-SE_Sopor.xzp' },
    { version: '0.7', file: 'sv-SE_Sopor.xzp' },
  ].map((each) => ({ ...each, folder: 'sv-SE_Sopor', details: { ...swedish, version: each.version } }));
  await page.route('**/translations.json', (route) =>
    route.fulfill({ json: { usuallySame: {}, versions: ['0.7', '0.6', '0.5', '0.1'], translations: list } }),
  );
  const source = await completeSource();
  const { buffer } = packFile('pack.xzp', source);
  await page.route('**/0.*/sv-SE_Sopor.*', (route) => route.fulfill({ body: buffer }));
}

const download = (page: Page) => table(page).getByRole('link', { name: 'Download Swedish by Sopor' });

test('offers each published file under its own name, at an address that can be copied', async ({ page, baseURL }) => {
  await publishEveryKind(page);
  await startWithFakeCore(page);
  for (const [version, file] of [
    ['0.7', 'sv-SE_Sopor.xzp'],
    ['0.5', 'sv-SE_Sopor.xzp'],
    ['0.1', 'sv-SE_Sopor.zip'],
  ]) {
    await choice(page).selectOption(version ?? '');
    await expect(download(page)).toHaveAttribute('href', `${baseURL}/${version}/${file}`);
    const waiting = page.waitForEvent('download');
    await download(page).click();
    const saved = await waiting;
    expect(saved.suggestedFilename()).toBe(file);
  }
  await expect(table(page).getByRole('button', { name: 'Swedish by Sopor: Work on it' })).toBeVisible();
});

test('marks older versions and says how to install each, without moving anything', async ({ page }) => {
  await publishEveryKind(page);
  await startWithFakeCore(page);
  await expect(table(page).getByRole('listitem')).toHaveCount(1);
  await expect(choice(page).locator('option')).toHaveText([
    '0.7 (latest)',
    '0.6 (older version)',
    '0.5 (older version)',
    '0.1 (older version)',
  ]);
  const facts = page.locator('#version-facts > [data-chosen]');
  const places = async () => {
    const boxes = [choice(page), page.locator('#version-facts'), page.getByLabel('Search translations'), page.locator('#published-list')];
    return Promise.all(boxes.map((each) => each.boundingBox().then((box) => [box?.x, box?.y, box?.width])));
  };
  for (const size of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
    await page.setViewportSize(size);
    await choice(page).selectOption('0.7');
    const before = await places();
    await expect(facts).not.toContainText('no longer supported');
    await expect(facts).toContainText('Media\\Locales');
    await expect(facts).toContainText('Settings, choose Language');
    await expect(facts).toContainText('Language Pack Downloader');
    await choice(page).selectOption('0.5');
    await expect(facts).toContainText(
      'Aurora 0.5 is no longer supported. Aurora 0.7 is recommended, and translations for 0.5 can be upgraded to it.',
    );
    await expect(facts).toContainText('1 translation for it can be downloaded below.');
    await expect(facts).toContainText('Media\\Locales');
    await expect(facts).not.toContainText('Language Pack Downloader');
    expect(await places()).toEqual(before);
    await choice(page).selectOption('0.1');
    await expect(facts).toContainText('.zip');
    await expect(facts).toContainText('only when the console is set to that language');
    await expect(facts).not.toContainText('Settings, choose Language');
    expect(await places()).toEqual(before);
    await choice(page).selectOption('0.6');
    await expect(facts).toContainText('You can still open a file made for it.');
    await expect(facts).toContainText('Language Pack Downloader');
    // With nothing listed there is no list, so only what is above its place is compared.
    expect((await places()).slice(0, 3)).toEqual(before.slice(0, 3));
  }
});

test('cuts nothing off behind the bar when opened with a kept translation', async ({ page }) => {
  await publish(page);
  await startWithFakeCore(page);
  await newTranslation(page);
  await setDetail(page, 'Translator', 'Nils');
  await expect(page.getByTestId('kept')).toBeVisible();
  await page.getByRole('button', { name: 'Back to all translations' }).click();
  await page.reload();
  const card = page.getByRole('list', { name: 'Translations kept in this browser' }).getByRole('listitem');
  await expect(card).toBeVisible();
  await expect(table(page).getByRole('listitem')).toHaveCount(2);
  expect(await page.locator('#start').evaluate((element) => element.scrollTop)).toBe(0);
  const bar = await page.locator('.start-head').boundingBox();
  expect((await card.boundingBox())?.y).toBeGreaterThanOrEqual((bar?.y ?? 0) + (bar?.height ?? 0));
});

test('shows nothing of flags for a version that has none', async ({ page }) => {
  await publishEveryKind(page);
  await startWithFakeCore(page);
  await choice(page).selectOption('0.5');
  await expect(table(page).locator('img')).toHaveCount(1);
  await choice(page).selectOption('0.1');
  await expect(download(page)).toBeVisible();
  await expect(table(page).locator('img')).toHaveCount(0);

  await newTranslation(page, '0.1');
  await page.getByRole('button', { name: 'Details', exact: true }).click();
  const details = page.getByRole('dialog', { name: 'Details', exact: true });
  await expect(details.getByLabel('Translator')).toBeVisible();
  await expect(details.getByRole('heading', { name: 'Flag' })).toBeHidden();
  await details.getByLabel('Translator').fill('Nils');
  await details.getByRole('button', { name: 'Close' }).click();
  await page.getByRole('button', { name: 'Back to all translations' }).click();
  await expect(page.locator('.kept-card')).toHaveCount(1);
  await expect(page.locator('.kept-card .card-flag')).toHaveCount(0);
});
