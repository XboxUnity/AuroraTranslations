/// <reference types="node" />
import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import type { Source } from '../../src/core/source';
import { fakeCore } from '../fakeCore';
import { setDetail } from './details';
import { choose, downloadFrom, openedFile, packFile, textFile } from './files';
import { fromMenu } from './menus';
import { newTranslation } from './starting';
import { startWithFakeCore } from './startWithFakeCore';

const swedish = { language: 'Swedish', displayName: 'svenska', code: 'sv-SE', translator: 'Sopor' };

async function english(version: string): Promise<[string, string][]> {
  const url = new URL(`../../../translations/${version}/EN-US.xml`, import.meta.url);
  return fakeCore.readStrings('EN-US.xml', await readFile(url));
}

/** A translation for `version` with the first texts translated. */
async function translation(version: string, translated = 40): Promise<Source> {
  const strings = (await english(version)).map(([name, text], index): [string, string] => {
    if (name === 'DynamicStrings.IDS_LOCALE_VERSION') {
      return [name, version];
    }
    if (index < translated && !name.startsWith('DynamicStrings.')) {
      return [name, `${text} (sv)`];
    }
    return [name, text];
  });
  return { details: { ...swedish, version }, strings, flag: new Uint8Array([1, 2, 3]) };
}

function manyFile(name: string, sources: Source[]) {
  const packs = sources.map((source) => ({ ...source, flag: [...source.flag] }));
  return textFile(name, `FAKEMANY\n${JSON.stringify(packs)}`);
}

async function publish(page: Page, source: Source) {
  const { version, code, translator } = source.details;
  const folder = `${code}_${translator}`;
  const entry = { version, folder, file: `${folder}.xzp`, details: source.details };
  await page.route('**/translations.json', (route) =>
    route.fulfill({ json: { usuallySame: {}, translations: [entry] } }),
  );
  const { buffer } = packFile('pack.xzp', source);
  await page.route(`**/${version}/${folder}.xzp`, (route) => route.fulfill({ body: buffer }));
}

const upgradeDialog = (page: Page) => page.getByRole('dialog', { name: 'Upgrade to Aurora 0.7' });
const notice = (page: Page) => page.getByTestId('opened-notice');
const translationBox = (page: Page) => page.getByRole('textbox', { name: /^Translation \(/ });
// The button is only marked as disabled, so that a press says why.
const pressShare = (page: Page) => page.locator('#share-button').dispatchEvent('click');

test.beforeEach(async ({ page }) => {
  await startWithFakeCore(page);
});

test('asks which translation of a file to open', async ({ page }) => {
  const first = await translation('0.7');
  const second = await translation('0.7');
  second.details.translator = 'Nils';
  await choose(page, manyFile('two.zip', [first, second]));
  const dialog = page.getByRole('dialog', { name: 'Open two.zip' });
  await dialog.getByLabel('Translation').selectOption({ index: 1 });
  await expect(dialog.getByLabel('Aurora version')).toBeHidden();
  await dialog.getByRole('button', { name: 'Open' }).click();
  await expect(page.getByLabel('Translator', { exact: true })).toHaveValue('Nils');
});

test('asks for the version of a file that does not say, and opens nothing on Cancel', async ({ page }) => {
  const xml = fakeCore.writeStrings([['DynamicStrings.IDS_LOCALE_ID', 'sv-SE']]);
  await choose(page, textFile('strings.xml', xml));
  const dialog = page.getByRole('dialog', { name: 'Open strings.xml' });
  await expect(dialog.getByLabel('Aurora version')).toHaveValue('0.7');
  await dialog.getByRole('button', { name: 'Cancel' }).click();
  await expect(page.getByRole('button', { name: 'Start a new one' })).toBeVisible();
  await choose(page, textFile('strings.xml', xml));
  await dialog.getByLabel('Aurora version').selectOption('0.6');
  await dialog.getByRole('button', { name: 'Open' }).click();
  await expect(openedFile(page)).toHaveAttribute('title', 'strings.xml');
  await expect(page.locator('#details input[name="version"]')).toHaveValue('0.6');
});

test('a closing that is told late does not answer the next question', async ({ page }) => {
  const xml = fakeCore.writeStrings([['DynamicStrings.IDS_LOCALE_ID', 'sv-SE']]);
  await choose(page, textFile('strings.xml', xml));
  const dialog = page.getByRole('dialog', { name: 'Open strings.xml' });
  await expect(dialog).toBeVisible();
  await dialog.dispatchEvent('close');
  await dialog.getByRole('button', { name: 'Open' }).click();
  await expect(openedFile(page)).toHaveAttribute('title', 'strings.xml');
});

test('says what was missing and offers the upgrade, until it is closed', async ({ page }) => {
  const source = await translation('0.6');
  source.flag = new Uint8Array();
  await choose(page, packFile('old.xzp', source));
  await expect(notice(page)).toContainText('old.xzp is for Aurora 0.6. Aurora 0.7 is the latest.');
  await expect(notice(page)).toContainText('No flag was found for it');
  await expect(page.getByRole('button', { name: 'Upgrade to Aurora 0.7' })).toBeVisible();
  await page.getByRole('button', { name: 'Hide this message' }).click();
  await expect(notice(page)).toBeHidden();
});

test('upgrades from More to a new copy that keeps its suggestions over a reload', async ({ page }) => {
  const source = await translation('0.6');
  // A tab that was called "Unity" up to 0.6 and is called "Profile" since.
  const name = 'Aurora_Settings.SettingsScene.SettingsTabScene.Tab2.TabButton.Text';
  source.strings = source.strings.map(([each, text]) => (each === name ? [each, 'Gammal text'] : [each, text]));
  await choose(page, packFile('old.xzp', source));
  await fromMenu(page, 'More', 'Upgrade to Aurora 0.7');
  await expect(upgradeDialog(page)).toContainText('old translations are used');
  await expect(upgradeDialog(page)).toContainText('% finished');
  const leftOut = upgradeDialog(page).locator('#upgrade-left-out');
  await expect(leftOut.getByRole('listitem').first()).toBeHidden();
  await leftOut.getByText('are not needed any more').click();
  await expect(leftOut.getByRole('listitem').first()).toBeVisible();
  await upgradeDialog(page).getByRole('button', { name: 'Cancel' }).click();
  await expect(openedFile(page)).toHaveAttribute('title', 'old.xzp');
  await fromMenu(page, 'More', 'Upgrade to Aurora 0.7');
  await upgradeDialog(page).getByRole('button', { name: 'Upgrade', exact: true }).click();
  await expect(openedFile(page)).toHaveAttribute('title', 'old.xzp, upgraded to 0.7');
  await expect(page.locator('#details input[name="version"]')).toHaveValue('0.7');
  await expect(page.locator('button[data-filter="todo"]')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByTestId('kept')).toBeVisible();
  await page.reload();
  await page.getByRole('searchbox').fill(name);
  await page.getByRole('row').filter({ hasText: 'Profile' }).last().click();
  const before = page.locator('.editor-before');
  await expect(before).toContainText('The English has changed');
  await before.getByRole('button', { name: 'Use it' }).click();
  await expect(translationBox(page)).toHaveValue('Gammal text');
});

test('upgrades also when the browser keeps nothing', async ({ page }) => {
  await page.addInitScript(() => {
    indexedDB.open = () => {
      throw new DOMException('blocked for the test', 'SecurityError');
    };
  });
  await page.reload();
  await choose(page, packFile('old.xzp', await translation('0.6')));
  await fromMenu(page, 'More', 'Upgrade to Aurora 0.7');
  await expect(upgradeDialog(page)).toContainText('kept in this browser could not be looked at');
  await upgradeDialog(page).getByRole('button', { name: 'Upgrade', exact: true }).click();
  await expect(openedFile(page)).toHaveAttribute('title', 'old.xzp, upgraded to 0.7');
});

test('fills in what a kept translation of the latest version misses, or copies', async ({ page }) => {
  await choose(page, packFile('new.xzp', await translation('0.7', 10)));
  // Only what was changed is kept.
  await setDetail(page, 'Name shown in Aurora (optional)', 'Sopor S');
  await expect(page.getByTestId('kept')).toBeVisible();
  await page.getByRole('button', { name: 'Back to all translations' }).click();
  await choose(page, packFile('old.xzp', await translation('0.6')));
  // The other one stays kept, which is asked about first.
  await page.getByRole('button', { name: 'Open it' }).click();
  await setDetail(page, 'Name shown in Aurora (optional)', 'Sopor S');
  await expect(page.getByTestId('kept')).toBeVisible();
  await page.getByRole('button', { name: 'Upgrade to Aurora 0.7' }).first().click();
  await expect(upgradeDialog(page)).toContainText('You already have');
  await expect(upgradeDialog(page).getByLabel('Fill in what is missing there')).toBeChecked();
  await expect(upgradeDialog(page)).toContainText('had not finished');
  await upgradeDialog(page).getByLabel('Start a separate copy').check();
  await expect(upgradeDialog(page)).toContainText('old translations are used');
  await upgradeDialog(page).getByLabel('Fill in what is missing there').check();
  await upgradeDialog(page).getByRole('button', { name: 'Upgrade', exact: true }).click();
  await expect(openedFile(page)).toHaveAttribute('title', 'new.xzp');
  await expect(page.locator('#details input[name="version"]')).toHaveValue('0.7');
});

test('upgrades a published translation of an older version from its card', async ({ page }) => {
  await publish(page, await translation('0.6'));
  await page.reload();
  await page.locator('#published-version').selectOption('0.6');
  await page
    .getByRole('list', { name: 'Published translations' })
    .getByRole('button', { name: 'Upgrade Swedish by Sopor to Aurora 0.7' })
    .click();
  await upgradeDialog(page).getByRole('button', { name: 'Upgrade', exact: true }).click();
  await expect(page.locator('#details input[name="version"]')).toHaveValue('0.7');
});

test('exports the files of Aurora 0.2 under their names', async ({ page }) => {
  await choose(page, packFile('old.zip', await translation('0.2')));
  await expect(openedFile(page)).toHaveAttribute('title', 'old.zip');
  const zip = await downloadFrom(page, 'Language pack (.zip)');
  expect(zip.download.suggestedFilename()).toBe('sv-SE_Sopor.zip');
  const table = await downloadFrom(page, 'Language file (.xus)');
  expect(table.download.suggestedFilename()).toBe('AuroraLang[SV-SE].xus');
});

test('holds back a pack with errors and goes to the first one', async ({ page }) => {
  const source = await translation('0.7');
  const [name, wording] = source.strings.find(([, text]) => /%1\$s/.test(text)) ?? ['', ''];
  expect(name).not.toBe('');
  const plain = wording.replace(/%\d+\$/g, '%');
  source.strings = source.strings.map(([each, text]) => (each === name ? [each, plain] : [each, text]));
  await choose(page, packFile('a.xzp', source));
  await page.getByRole('button', { name: 'Export', exact: true }).click();
  await expect(page.locator('#pack-hint')).toHaveText('Fix the errors to export the language pack.');
  await page.locator('#download-pack').dispatchEvent('click');
  await expect(translationBox(page)).toHaveValue(plain);
});

test('corrects a placeholder written the other way', async ({ page }) => {
  const source = await translation('0.7');
  const [name, wording] = source.strings.find(([, text]) => /%1\$s/.test(text)) ?? ['', ''];
  expect(name).not.toBe('');
  const plain = wording.replace(/%\d+\$/g, '%');
  source.strings = source.strings.map(([each, text]) => (each === name ? [each, plain] : [each, text]));
  await choose(page, packFile('a.xzp', source));
  await page.getByRole('button', { name: /^Problems/ }).click();
  await page.getByRole('row').filter({ hasText: plain.slice(0, 15) }).first().click();
  await page.getByRole('button', { name: 'Correct it' }).click();
  await expect(translationBox(page)).toHaveValue(wording);
});

test('finds nothing wrong with the files of a new translation for Aurora 0.1', async ({ page }) => {
  await newTranslation(page, '0.1');
  // The language was chosen at the start, so the plain file has all it needs.
  await expect(page.locator('button[data-filter="problems"]')).toHaveText('Problems 0');
  const table = await downloadFrom(page, 'Language file (.xus)');
  expect(table.download.suggestedFilename()).toBe('AuroraLang[SV-SE].xus');
  const sources = await downloadFrom(page, 'Source files (.zip)');
  expect(sources.download.suggestedFilename()).toBe('sv-SE.zip');
  await pressShare(page);
  await expect(page.getByRole('dialog', { name: 'Details', exact: true })).toBeVisible();
  await expect(page.locator('#share-hint')).toHaveText('To share it, fill in the translator under Details.');
});
