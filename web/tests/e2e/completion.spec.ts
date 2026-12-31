import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { openWith, progress, row, startNew, textBox, translatableNames } from './editorHelpers';
import { choose, completeSource, downloadFrom, packFile } from './files';
import { startWithFakeCore } from './startWithFakeCore';

const remaining = (page: Page) => page.getByRole('button', { name: /^To do/ });
const everything = (page: Page) => page.getByRole('button', { name: /^All \d/ });
const finished = (page: Page) => page.getByRole('button', { name: /^Finished \d/ });
const bar = (page: Page) => page.getByRole('progressbar', { name: 'Finished' });
const markFinished = (page: Page) => page.getByRole('button', { name: /^Mark finished/ });
const sections = (page: Page) => page.getByLabel('Section').locator('option');
const grouped = (count: number) => count.toLocaleString('en-US');
const percent = (done: number, all: number) => Math.floor((done * 100) / all);

async function counted(page: Page, done: number, all: number): Promise<void> {
  await expect(progress(page)).toHaveText(`${percent(done, all)}%, ${grouped(all - done)} left`);
  await expect(sections(page).first()).toHaveText(`All sections (${grouped(done)} of ${grouped(all)})`);
  await expect(bar(page)).toHaveJSProperty('value', done);
  // The numbers over the list add up.
  await expect(everything(page)).toHaveText(`All ${grouped(all)}`);
  await expect(remaining(page)).toHaveText(`To do ${grouped(all - done)}`);
  await expect(finished(page)).toHaveText(`Finished ${grouped(done)}`);
}

async function savedMarks(page: Page): Promise<unknown> {
  const { bytes } = await downloadFrom(page, 'details.json');
  return (JSON.parse(bytes.toString()) as { sameAsEnglish?: unknown }).sameAsEnglish;
}

test('counts what is marked finished, lists what is left and marks what is the same in the language', async ({ page }) => {
  const names = await translatableNames();
  const [first = '', second = '', third = ''] = names;
  const all = names.length;
  await startWithFakeCore(page);
  await openWith(page, []);
  await counted(page, 0, all);
  await expect(remaining(page)).toHaveText(`To do ${grouped(all)}`);

  await row(page, first).click();
  await textBox(page).fill('ett');
  // Still to do until the translator says that it is finished.
  await counted(page, 0, all);
  await row(page, first).getByRole('checkbox', { name: 'Finished' }).click();
  await counted(page, 1, all);
  await remaining(page).click();
  await expect(row(page, first)).toHaveCount(0);
  await expect(row(page, second)).toBeVisible();
  await expect(remaining(page)).toHaveAttribute('aria-pressed', 'true');

  await row(page, second).click();
  await row(page, third).click({ modifiers: ['Shift'] });
  await markFinished(page).click();
  await counted(page, 3, all);
  // What is done leaves the list of what is left.
  await expect(row(page, second)).toHaveCount(0);
  expect(await savedMarks(page)).toEqual([second, third].sort());

  await everything(page).click();
  await expect(row(page, first)).toBeVisible();
  await expect(remaining(page)).toHaveText(`To do ${grouped(all - 3)}`);

  // A marked text that gets words of its own is no longer listed as the same.
  await row(page, second).click();
  await textBox(page).fill('tva');
  await counted(page, 3, all);
  expect(await savedMarks(page)).toEqual([third]);
});

test('leaves what is usually kept in English to do, and shows the percent of each published one', async ({ page }) => {
  const names = await translatableNames();
  const [first = ''] = names;
  const details = { language: 'Swedish', displayName: 'svenska', code: 'sv-SE', translator: 'Sopor', version: '0.7' };
  const translations = [{ version: '0.7', folder: 'sv-SE_Sopor', file: 'sv-SE_Sopor.xzp', details, texts: 1000, translated: 999 }];
  await page.route('**/translations.json', (route) =>
    route.fulfill({ json: { usuallySame: { '0.7': [first] }, translations } }),
  );
  await startWithFakeCore(page);
  const list = page.getByRole('list', { name: 'Published translations' });
  await expect(list.getByRole('button', { name: 'Swedish by Sopor' })).toHaveAccessibleDescription('99% translated');
  await startNew(page);
  await counted(page, 0, names.length);
  await row(page, first).getByRole('checkbox', { name: 'Finished' }).click();
  await counted(page, 1, names.length);
  await finished(page).click();
  await expect(page.locator('.editor-row')).toHaveCount(1);
});

test('opened files of a published translation take its marks', async ({ page }) => {
  const names = await translatableNames();
  const [first = ''] = names;
  const source = await completeSource();
  const details = { ...source.details, sameAsEnglish: [first] };
  const translations = [{ version: '0.7', folder: 'sv-SE_Sopor', file: 'sv-SE_Sopor.xzp', details }];
  await page.route('**/translations.json', (route) => route.fulfill({ json: { usuallySame: {}, translations } }));
  await startWithFakeCore(page);
  await choose(page, packFile('mine.xzp', source));
  await counted(page, 1, names.length);
  await expect(row(page, first)).toHaveClass(/finished/);
  // Not the translator's change.
  await expect(page.locator('#workspace')).toHaveAttribute('data-unsaved', 'false');
  expect(await savedMarks(page)).toEqual([first]);
});

test('a click that is under way when the list arrives still selects its row', async ({ page }) => {
  const names = await translatableNames();
  const [first = '', second = ''] = names;
  const source = await completeSource();
  const details = { ...source.details, sameAsEnglish: [first] };
  const translations = [{ version: '0.7', folder: 'sv-SE_Sopor', file: 'sv-SE_Sopor.xzp', details }];
  let release = () => {};
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route('**/translations.json', async (route) => {
    await held;
    await route.fulfill({ json: { usuallySame: {}, translations } });
  });
  await startWithFakeCore(page);
  await choose(page, packFile('mine.xzp', source));
  await counted(page, 0, names.length);
  await row(page, second).hover();
  await page.mouse.down();
  release();
  await counted(page, 1, names.length);
  await page.mouse.up();
  await expect(textBox(page)).toBeVisible();
});
