/// <reference types="node" />
import { execFileSync } from 'node:child_process';
import { copyFile, cp, glob, mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test } from '@playwright/test';
import type { BrowserContext, Page } from '@playwright/test';
import type { BuiltSite } from './builtSite';
import { choose, downloadFrom, openedFile, textFile } from './files';
import { serveBuiltSite } from './serveBuiltSite';
import { newTranslation } from './starting';
import { openDetails, setDetail } from './details';

const repository = fileURLToPath(new URL('../../../', import.meta.url));
const web = join(repository, 'web');
const translations = join(repository, 'translations');
const PACK_BUTTON = 'Language pack (.xzp)';
// The first build of the command line tool takes long.
const SETUP_TIMEOUT = 600_000;
// It runs the command line tool twice.
const OWN_UPDATE_TIMEOUT = 120_000;
const PACKS = ['0.7/sv-SE_Sopor', '0.7/ar_mansoor', '0.6/sv-SE_Sopor'];
/** A version there are no English texts for on the page. */
const UNKNOWN_VERSION = '9.9';
/** Browsers ask for this at the root of every host, whatever the page says. */
const BROWSER_ICON = '/favicon.ico';

// One worker, so that everything is built once.
test.describe.configure({ mode: 'serial' });

let work: string;
let site: BuiltSite;
const packs = new Map<string, Buffer>();

function commandLine(...args: string[]) {
  const manifest = join(repository, 'tool', 'Cargo.toml');
  execFileSync('cargo', ['run', '--quiet', '--locked', '--manifest-path', manifest, '-p', 'aurora-lang-cli', '--', ...args], {
    cwd: repository,
    stdio: 'inherit',
  });
}

async function buildPack(folder: string, translationsFolder: string, name: string) {
  const pack = join(work, `${name}.xzp`);
  commandLine('--translations', translationsFolder, 'build', join(translationsFolder, folder), '--output', pack);
  return readFile(pack);
}

/** A pack that is fine, for a version the page does not know. */
async function buildUnknownPack(): Promise<Buffer> {
  const folder = join(work, 'unknown');
  const translation = join(folder, UNKNOWN_VERSION, 'sv-SE_Sopor');
  await mkdir(translation, { recursive: true });
  const texts = `<root>\n<data name="DynamicStrings.IDS_LOCALE_VERSION"><value>${UNKNOWN_VERSION}</value></data>\n</root>\n`;
  await writeFile(join(folder, UNKNOWN_VERSION, 'EN-US.xml'), texts);
  await writeFile(join(translation, 'strings.xml'), texts);
  const example = join(translations, '0.7', 'sv-SE_Sopor');
  const details = (await readFile(join(example, 'details.json'), 'utf8')).replace('"0.7"', `"${UNKNOWN_VERSION}"`);
  await writeFile(join(translation, 'details.json'), details);
  await copyFile(join(example, 'flag.png'), join(translation, 'flag.png'));
  return buildPack(join(UNKNOWN_VERSION, 'sv-SE_Sopor'), folder, 'unknown');
}

test.beforeAll(async () => {
  test.setTimeout(SETUP_TIMEOUT);
  // Playwright clears this folder before the next run.
  const { project, workerIndex } = test.info();
  work = join(project.outputDir, `site-with-packs-${workerIndex}`);
  await mkdir(work, { recursive: true });
  const folder = join(work, 'site');
  // The lists and packs as the command line tool publishes them, with the page beside them.
  commandLine('--translations', translations, 'publish', '--output', folder, '--base-url', 'https://example.org/');
  // `npm run e2e` has built the WebAssembly already.
  // Vite would empty a folder inside the project first, and with it what was just published.
  execFileSync(process.execPath, ['node_modules/vite/bin/vite.js', 'build', '--outDir', folder, '--no-emptyOutDir'], {
    cwd: web,
    stdio: 'inherit',
  });
  for (const [index, name] of PACKS.entries()) {
    packs.set(name, await buildPack(name, translations, `pack${index}`));
  }
  packs.set(UNKNOWN_VERSION, await buildUnknownPack());
  site = await serveBuiltSite(folder);
});

test.afterAll(async () => {
  await site?.close();
});

function packNamed(name: string) {
  const buffer = packs.get(name);
  if (buffer === undefined) {
    throw new Error(`No pack was built for ${name}.`);
  }
  return { name: 'input.xzp', mimeType: 'application/octet-stream', buffer: Buffer.from(buffer) };
}

async function openPage(page: Page) {
  await page.goto(site.url);
  await expect(page.getByRole('button', { name: 'Open a file' })).toBeVisible();
}

for (const name of PACKS) {
  test(`${name} downloads byte for byte as the command line tool built it`, async ({ page }) => {
    await openPage(page);
    const input = packNamed(name);
    const started = Date.now();
    await choose(page, input);
    await expect(openedFile(page)).toHaveAttribute('title', 'input.xzp');
    console.log(`Opening ${name} took ${Date.now() - started} ms.`);
    const { bytes } = await downloadFrom(page, PACK_BUTTON);
    expect(bytes.equals(input.buffer)).toBe(true);
  });
}

test('every published pack, opened as a file, keeps its own folder', async ({ page }) => {
  test.setTimeout(SETUP_TIMEOUT);
  const { translations: list } = JSON.parse(await readFile(join(work, 'site', 'translations.json'), 'utf8')) as {
    translations: { version: string; folder: string; file: string }[];
  };
  const kept: string[] = [];
  for await (const file of glob('*/*/details.json', { cwd: join(repository, 'translations') })) {
    kept.push(file);
  }
  expect(list).toHaveLength(kept.length);
  await openPage(page);
  const wrong: string[] = [];
  for (const [index, { version, folder, file }] of list.entries()) {
    // A pack, or for Aurora 0.1 and 0.2 a zip.
    const name = `${version}-${file}`;
    console.log(`Pack ${index + 1}/${list.length}: ${name}`);
    const buffer = await readFile(join(work, 'site', version, file));
    await choose(page, { name, mimeType: 'application/octet-stream', buffer });
    await expect(openedFile(page)).toHaveAttribute('title', `${name}`);
    // The plain file of Aurora 0.1 and 0.2 does not say whose it is, so it is not matched with the list.
    if (version === '0.1' || version === '0.2') {
      continue;
    }
    // Shown once the pack has been found in the list.
    await expect(page.getByTestId('published-note')).not.toHaveAttribute('hidden');
    const suggested = await page.getByLabel('Folder name').inputValue();
    if (suggested !== folder) {
      wrong.push(`${name} got ${suggested}`);
    }
  }
  expect(wrong).toEqual([]);
});

test('a new translation with an edited detail opens again with it', async ({ page }) => {
  await openPage(page);
  await newTranslation(page);
  await setDetail(page, 'Language (in English)', 'Swedish');
  await setDetail(page, "Language's own name", 'svenska');
  await setDetail(page, 'Language code', 'sv-SE');
  await setDetail(page, 'Translator', 'Nils');
  await openDetails(page);
  await page.getByLabel('Search flags').fill('swe');
  await page.getByRole('button', { name: 'Sweden' }).click();
  await setDetail(page, 'Name shown in Aurora (optional)', 'Nils Å');
  const { download, bytes } = await downloadFrom(page, PACK_BUTTON);
  expect(download.suggestedFilename()).toBe('sv-SE_Nils.xzp');

  await page.goto(site.url);
  await choose(page, { name: 'mine.xzp', mimeType: 'application/octet-stream', buffer: Buffer.from(bytes) });
  // The new translation was returned to by the reload, so opening another one asks first.
  await page.getByRole('button', { name: 'Open it' }).click();
  await expect(openedFile(page)).toHaveAttribute('title', 'mine.xzp');
  await expect(page.getByLabel('Name shown in Aurora (optional)')).toHaveValue('Nils Å');
  await expect(page.getByLabel('Language code')).toHaveValue('sv-SE');
  await expect(page.getByLabel("Language's own name")).toHaveValue('svenska');
  expect(site.missing.filter((path) => path !== BROWSER_ICON)).toEqual([]);
});

test('a damaged pack and a pack for an unknown version say what is wrong', async ({ page }) => {
  await openPage(page);
  await choose(page, textFile('broken.xzp', 'rubbish'));
  await expect(page.getByRole('status')).toContainText('broken.xzp: this is not a translation that can be opened');
  await choose(page, { ...packNamed(UNKNOWN_VERSION), name: 'old.xzp' });
  await expect(page.getByRole('status')).toHaveText(`old.xzp: There are no English texts for version ${UNKNOWN_VERSION}.`);
});

test('says that the page is loading, and what to do when it cannot', async ({ page }) => {
  let release = () => {};
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route(/\.wasm$/, async (route) => {
    await held;
    await route.abort();
  });
  await page.goto(site.url);
  await expect(page.getByText('Loading Aurora Translations...')).toBeVisible();
  release();
  await expect(page.getByText('Aurora Translations could not be loaded.')).toBeVisible();
  await expect(page.getByRole('button')).toHaveCount(0);
});

test('everything in a new translation for 0.7 is still to do', async ({ page }) => {
  await openPage(page);
  await newTranslation(page);
  await expect(page.getByTestId('progress')).toHaveText('0%, 1,098 left');
});

test('the development server starts the real core too', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('button', { name: 'Open a file' })).toBeVisible();
});

/** Lets only the built site through. GitHub gets a stand-in, and every other address is noted. */
async function offline(context: BrowserContext): Promise<{ github: string[]; other: string[] }> {
  const asked = { github: [] as string[], other: [] as string[] };
  const origin = new URL(site.url).origin;
  await context.route(
    (url) => url.protocol.startsWith('http') && url.origin !== origin,
    (route) => {
      const url = new URL(route.request().url());
      if (url.hostname !== 'github.com') {
        asked.other.push(url.href);
        return route.abort();
      }
      asked.github.push(url.href);
      return route.fulfill({ contentType: 'text/html', body: '<p>GitHub stand-in</p>' });
    },
  );
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  return asked;
}

async function open(page: Page, version: string, language: string) {
  await page.goto(site.url);
  await page.locator('#published-version').selectOption(version);
  await page.getByRole('button', { name: new RegExp(`^${language} by `) }).click();
  await expect(page.getByTestId('progress')).toContainText(' left');
}

for (const [version, language, translator] of [
  ['0.7', 'Swedish', 'Sopor'],
  ['0.7', 'Hebrew', 'JustMoon'],
  ['0.6', 'Swedish', 'Sopor'],
]) {
  test(`${language} for ${version} is continued and shared, and the tool takes it in`, async ({ page, context }) => {
    const asked = await offline(context);
    await open(page, version ?? '', language ?? '');
    await expect(page.getByLabel('Translator', { exact: true })).toHaveValue(translator ?? '');
    await setDetail(page, 'Translator', 'Nils');
    await page.getByRole('button', { name: 'Share', exact: true }).click();
    const opened = context.waitForEvent('page');
    await page.getByRole('button', { name: 'Copy and open GitHub' }).click();
    await (await opened).waitForLoadState();
    await page.bringToFront();
    const text = await page.evaluate(() => navigator.clipboard.readText());

    const received = join(work, `received-${version}-${language}`);
    await mkdir(received, { recursive: true });
    await cp(join(translations, version ?? ''), join(received, version ?? ''), { recursive: true });
    const input = join(received, 'shared.txt');
    const report = join(received, 'report.json');
    await writeFile(input, text);
    commandLine('receive', '--input', input, '--translations', received, '--report', report);
    let folder = 'sv-SE_Nils';
    if (language === 'Hebrew') {
      folder = 'he-IL_Nils';
    }
    const details = JSON.parse(await readFile(join(received, version ?? '', folder, 'details.json'), 'utf8')) as {
      translator: string;
      credit: string;
    };
    expect(details.translator).toBe('Nils');
    expect(details.credit).toBe(`Nils, ${translator}`);
    expect(asked.github).toHaveLength(1);
    expect(asked.other).toEqual([]);
  });
}

test('the translator\'s own update, once published, is not taken for a newer version', async ({ page, context }) => {
  test.setTimeout(OWN_UPDATE_TIMEOUT);
  await offline(context);
  await open(page, '0.7', 'Swedish');
  await page.locator('.editor-row').first().click();
  await page.getByRole('textbox', { name: /^Translation/ }).fill('Ändrad text\nmed två rader');
  await expect(page.getByTestId('kept')).toBeVisible();
  await page.getByRole('button', { name: 'Share', exact: true }).click();
  await page.getByRole('button', { name: 'Copy and open GitHub' }).click();
  await expect(page.getByRole('dialog', { name: 'Share your translation' })).toContainText('Copied.');
  const text = await page.evaluate(() => navigator.clipboard.readText());

  // The tool takes it in, and the site publishes it.
  const received = join(work, 'own-update');
  await cp(translations, received, { recursive: true });
  const input = join(work, 'own-update.txt');
  await writeFile(input, text);
  const report = join(work, 'own-update.json');
  commandLine('receive', '--input', input, '--translations', received, '--report', report);
  const published = join(work, 'own-update-site');
  commandLine('--translations', received, 'publish', '--output', published, '--base-url', 'https://example.org/');
  const pack = await readFile(join(published, '0.7', 'sv-SE_Sopor.xzp'));
  expect(pack.equals(await readFile(join(work, 'site', '0.7', 'sv-SE_Sopor.xzp')))).toBe(false);
  await context.route('**/0.7/sv-SE_Sopor.xzp', (route) => route.fulfill({ body: pack }));

  await page.goto(site.url);
  await page.getByRole('button', { name: 'Share', exact: true }).click();
  await expect(page.getByRole('dialog', { name: 'Share your translation' })).toBeVisible();
  await expect(page.getByRole('dialog').filter({ hasText: 'A newer version' })).toBeHidden();
  await expect(page.getByTestId('newer-notice')).toBeHidden();
});

test('the zip of the source files opens again with the same texts', async ({ page }) => {
  await openPage(page);
  await newTranslation(page);
  // With a flag, since opening a file without one looks one up.
  await openDetails(page);
  await page.getByLabel('Search flags').fill('swe');
  await page.getByRole('button', { name: 'Sweden' }).click();
  await page.getByRole('button', { name: 'Close', exact: true }).click();
  const progress = page.getByTestId('progress');
  await expect(progress).toContainText(' left');
  const zip = await downloadFrom(page, 'Source files (.zip)');
  expect(zip.bytes.subarray(0, 2).toString()).toBe('PK');
  await choose(page, { name: 'mine.zip', mimeType: 'application/zip', buffer: Buffer.from(zip.bytes) });
  await expect(openedFile(page)).toHaveAttribute('title', 'mine.zip');
  // A file does not tell which of its changed texts are finished, so the two that the language filled in are.
  await expect(progress).toHaveText('0%, 1,096 left');
  const strings = await downloadFrom(page, 'strings.xml');
  const again = await downloadFrom(page, 'Source files (.zip)');
  expect(again.bytes.equals(zip.bytes)).toBe(true);
  expect(strings.bytes.toString()).toContain('<root');
});

const oldFiles = join(repository, 'tool', 'core', 'tests', 'data');

/** The upgrade the notice above the page offers, made. */
async function upgradeFromNotice(page: Page) {
  await page.locator('#opened-upgrade').click();
  await page.getByRole('dialog', { name: 'Upgrade to Aurora 0.7' }).getByRole('button', { name: 'Upgrade', exact: true }).click();
  await expect(page.locator('#details input[name="version"]')).toHaveValue('0.7');
}

test('the text file of Aurora 0.2 opens, and is written again', async ({ page }) => {
  await openPage(page);
  const buffer = await readFile(join(oldFiles, 'released-0.2-sv-SE.xus'));
  await choose(page, { name: 'AuroraLang[SV-SE].xus', mimeType: 'application/octet-stream', buffer });
  await expect(openedFile(page)).toHaveAttribute('title', 'AuroraLang[SV-SE].xus');
  await expect(page.locator('#details input[name="version"]')).toHaveValue('0.2');
  const table = await downloadFrom(page, 'Language file (.xus)');
  expect(table.download.suggestedFilename()).toBe('AuroraLang[SV-SE].xus');
  expect(table.bytes.subarray(0, 4).toString()).toBe('XUIS');
});

test('an old strings file opens and is upgraded', async ({ page }) => {
  await openPage(page);
  const buffer = await readFile(join(translations, '0.6', 'sv-SE_Sopor', 'strings.xml'));
  await choose(page, { name: 'strings.xml', mimeType: 'text/xml', buffer });
  await upgradeFromNotice(page);
});

test('a pack for 0.6 is upgraded to 0.7 and exported', async ({ page }) => {
  await openPage(page);
  await choose(page, packNamed('0.6/sv-SE_Sopor'));
  await upgradeFromNotice(page);
  const { bytes } = await downloadFrom(page, PACK_BUTTON);
  await page.goto(site.url);
  await page.getByRole('button', { name: 'Back to all translations' }).click();
  await choose(page, { name: 'upgraded.xzp', mimeType: 'application/octet-stream', buffer: Buffer.from(bytes) });
  await page.getByRole('button', { name: 'Open it' }).click();
  await expect(page.locator('#details input[name="version"]')).toHaveValue('0.7');
});

test('a pack without language.dat opens from what its texts say', async ({ page }) => {
  const input = packNamed('0.7/sv-SE_Sopor');
  // The same pack, with that file under a name nothing reads. A pack keeps names as UTF-16.
  const wide = (name: string) => Buffer.from(name, 'utf16le').swap16();
  const at = input.buffer.indexOf(wide('language.dat'));
  expect(at).toBeGreaterThan(0);
  input.buffer.set(wide('languagx.dat'), at);
  await openPage(page);
  await choose(page, input);
  await expect(page.getByTestId('opened-notice')).toContainText('language.dat');
  await expect(page.getByLabel('Translator', { exact: true })).toHaveValue('Sopor');
});

test('the files of a new translation for 0.1 have nothing wrong', async ({ page }) => {
  await openPage(page);
  await newTranslation(page, '0.1');
  await expect(page.locator('button[data-filter="problems"]')).toHaveText('Problems 0');
  const table = await downloadFrom(page, 'Language file (.xus)');
  expect(table.bytes.subarray(0, 4).toString()).toBe('XUIS');
});

for (const version of ['0.1']) {
  test(`a published translation for ${version} is continued from its card`, async ({ page }) => {
    await openPage(page);
    await page.locator('#published-version').selectOption(version);
    await page.getByRole('button', { name: /^French by / }).first().click();
    await expect(page.getByTestId('progress')).toContainText(' left');
    await expect(page.getByTestId('published-note')).not.toHaveAttribute('hidden');
  });
}
