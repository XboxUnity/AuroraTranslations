import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { row, startNew, textBox, translatableNames, openWith, progress, progressLine } from './editorHelpers';
import { completeSource, downloadFrom, packFile, choose } from './files';
import { startWithFakeCore } from './startWithFakeCore';
import { setDetail } from './details';

const kept = (page: Page) => page.getByTestId('kept');
const savedList = (page: Page) => page.getByRole('list', { name: 'Translations kept in this browser' });
const warning = (page: Page) => page.getByTestId('storage-warning');

const warnsOnLeaving = (page: Page) =>
  page.evaluate(() => {
    const event = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(event);
    return event.defaultPrevented;
  });

async function translateFirst(page: Page, text: string): Promise<string> {
  const [first = ''] = await translatableNames();
  await row(page, first).click();
  await textBox(page).fill(text);
  return first;
}

test('keeps the work in the browser and continues it after closing', async ({ context }) => {
  const names = await translatableNames();
  const [first = '', second = ''] = names;
  const page = await context.newPage();
  await startWithFakeCore(page);
  await startNew(page);
  await setDetail(page, 'Translator', 'Nils');
  await setDetail(page, 'Language (in English)', 'Swedish');
  await setDetail(page, 'Folder name', 'mine');
  await translateFirst(page, 'ett');
  await textBox(page).press('Control+Enter');
  await expect(kept(page)).toContainText('kept in this browser', { timeout: 1000 });
  await textBox(page).fill('två');
  await textBox(page).press('Control+s');
  await expect(page.getByRole('status').filter({ hasText: /saved in this browser/i })).toBeVisible();
  expect(await warnsOnLeaving(page)).toBeFalsy();
  await page.close();

  const again = await context.newPage();
  await startWithFakeCore(again);
  const entry = savedList(again).getByRole('listitem');
  await expect(entry).toContainText('Swedish');
  await expect(entry).toContainText('by Nils, 0.7');
  await expect(entry).toContainText(/\d{4}/);
  await entry.getByRole('button', { name: 'Continue' }).click();
  await expect(again.getByLabel('Translator')).toHaveValue('Nils');
  await expect(again.getByLabel('Folder name')).toHaveValue('mine');
  // Both are translated, and only the first is marked finished.
  await expect(progress(again)).toHaveText(await progressLine(1));
  await expect(row(again, first)).toContainText('ett');
  await expect(row(again, second)).toContainText('två');
});

// Longer than a closing tab takes to let go, and well within what the page waits.
const LETS_GO_AFTER_MS = 3000;
// Longer than the page waits before it says that another tab has the work.
const SAID_WITHIN = { timeout: 10_000 };

/** Holds the lock of the only kept translation in another page, which lets go of it shortly. */
async function holdShortly(holder: Page, id: string): Promise<void> {
  await holder.evaluate(
    ({ name, time }) =>
      new Promise<void>((held) => {
        void navigator.locks.request(name, () => {
          held();
          return new Promise<void>((release) => setTimeout(release, time));
        });
      }),
    { name: id, time: LETS_GO_AFTER_MS },
  );
}

/** Keeps one translation, and returns the name of the lock that its tab held. */
async function keepOne(page: Page): Promise<string> {
  await startWithFakeCore(page);
  await startNew(page);
  await setDetail(page, 'Translator', 'Nils');
  await translateFirst(page, 'ett');
  await expect(kept(page)).toBeVisible();
  const held = await page.evaluate(async () => (await navigator.locks.query()).held ?? []);
  const lock = held.find(({ name }) => name?.startsWith('aurora-work:'));
  await page.close();
  return lock?.name ?? '';
}

for (const action of ['Continue', 'Delete'] as const) {
  test(`"${action}" waits for a tab that is still closing`, async ({ context }) => {
    const id = await keepOne(await context.newPage());
    const again = await context.newPage();
    await startWithFakeCore(again);
    const entry = savedList(again).getByRole('listitem');
    await expect(entry).toBeVisible();
    const holder = await context.newPage();
    await startWithFakeCore(holder);
    if (action === 'Delete') {
      await entry.getByRole('button', { name: action }).click();
      await holdShortly(holder, id);
      await again.getByRole('dialog').getByRole('button', { name: 'Delete it' }).click();
      await expect(again.getByRole('status')).toContainText('is deleted');
      await expect(entry).toHaveCount(0);
    } else {
      await holdShortly(holder, id);
      await entry.getByRole('button', { name: action }).click();
      await expect(again.getByRole('status')).toContainText('Opening');
      await expect(again.getByLabel('Translator')).toHaveValue('Nils');
    }
  });
}

test('a translation that another tab keeps open is not deleted', async ({ context }) => {
  const first = await context.newPage();
  await startWithFakeCore(first);
  await startNew(first);
  await translateFirst(first, 'ett');
  await expect(kept(first)).toBeVisible();
  const second = await context.newPage();
  await startWithFakeCore(second);
  const entry = savedList(second).getByRole('listitem');
  await entry.getByRole('button', { name: 'Delete' }).click();
  await second.getByRole('dialog').getByRole('button', { name: 'Delete it' }).click();
  await expect(second.getByRole('status')).toContainText('open in another tab, so it was not deleted', SAID_WITHIN);
  await expect(entry).toHaveCount(1);
});

test('keeps several translations and deletes one after asking', async ({ page }) => {
  await startWithFakeCore(page);
  await startNew(page);
  await translateFirst(page, 'ett');
  await expect(kept(page)).toBeVisible();
  const source = await completeSource();
  await choose(page, packFile('other.xzp', source));
  await page.getByRole('button', { name: 'Open it' }).click();
  await expect(page.getByRole('heading', { name: 'Swedish by Sopor' })).toBeVisible();
  await setDetail(page, 'Translator', 'Nils');
  const entries = savedList(page).getByRole('listitem');
  await page.getByRole('button', { name: 'Back to all translations' }).click();
  await expect(entries).toHaveCount(2);
  const older = entries.filter({ hasNotText: 'Nils' });
  await older.getByRole('button', { name: 'Delete' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Keep my work' }).click();
  await expect(entries).toHaveCount(2);
  await older.getByRole('button', { name: 'Delete' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Delete it' }).click();
  await expect(entries).toHaveCount(1);
});

test('a second tab says that the translation is open and does not overwrite it', async ({ context }) => {
  const source = await completeSource();
  const first = await context.newPage();
  await startWithFakeCore(first);
  await choose(first, packFile('same.xzp', source));
  await expect(progress(first)).toContainText(' left');
  const name = await translateFirst(first, 'from the first tab');
  await expect(kept(first)).toBeVisible();

  const second = await context.newPage();
  await startWithFakeCore(second);
  await savedList(second).getByRole('button', { name: 'Continue' }).click();
  await expect(second.getByRole('status')).toContainText('already open in another tab', SAID_WITHIN);
  await expect(second.locator('#workspace')).toBeHidden();

  await choose(second, packFile('same.xzp', source));
  await expect(second.getByTestId('other-tab')).toContainText('also open in another tab');
  await translateFirst(second, 'from the second tab');
  await expect(kept(second)).toBeVisible();
  await second.getByRole('button', { name: 'Back to all translations' }).click();
  await expect(savedList(second).getByRole('listitem')).toHaveCount(2);

  await first.close();
  await second.close();
  const third = await context.newPage();
  await startWithFakeCore(third);
  const entries = savedList(third).getByRole('listitem');
  await expect(entries).toHaveCount(2);
  // The newest is listed first.
  await entries.nth(1).getByRole('button', { name: 'Continue' }).click();
  await expect(row(third, name)).toContainText('from the first tab');
});

test('a translation in another tab opens here instead, with what was just typed there', async ({ context }) => {
  const first = await context.newPage();
  await startWithFakeCore(first);
  const plain = await first.title();
  await startNew(first);
  await setDetail(first, 'Translator', 'Nils');
  await expect(first).toHaveTitle(/ by Nils, 0\.7$/);
  await expect(kept(first)).toBeVisible();
  const second = await context.newPage();
  await startWithFakeCore(second);
  await savedList(second).getByRole('button', { name: 'Continue' }).click();
  const instead = second.getByRole('button', { name: 'Open it here instead' });
  await expect(instead).toBeVisible(SAID_WITHIN);
  const name = await translateFirst(first, 'the last words');
  await instead.click();
  await expect(row(second, name)).toContainText('the last words');
  await expect(second).toHaveTitle(/ by Nils, 0\.7$/);
  await expect(instead).toBeHidden();
  await expect(first.getByRole('status')).toContainText('closed here because you opened it in another tab');
  await expect(first.locator('#workspace')).toBeHidden();
  await expect(first).toHaveTitle(plain);
  await expect(savedList(second)).toBeHidden();
});

test('a tab that cannot save keeps its translation, and the other one says why', async ({ context }) => {
  const first = await context.newPage();
  await startWithFakeCore(first);
  await startNew(first);
  const name = await translateFirst(first, 'ett');
  await expect(kept(first)).toBeVisible();
  const second = await context.newPage();
  await startWithFakeCore(second);
  await savedList(second).getByRole('button', { name: 'Continue' }).click();
  const instead = second.getByRole('button', { name: 'Open it here instead' });
  await expect(instead).toBeVisible(SAID_WITHIN);
  await first.evaluate(() => {
    IDBObjectStore.prototype.put = () => {
      throw new DOMException('full for the test', 'QuotaExceededError');
    };
  });
  await translateFirst(first, 'not saved');
  await instead.click();
  await expect(second.getByRole('status')).toContainText('The other tab cannot save its changes');
  await expect(second.locator('#workspace')).toBeHidden();
  await expect(row(first, name)).toBeVisible();
});

for (const failure of ['blocked', 'full'] as const) {
  test(`storage that is ${failure} gives a warning that stays, and work goes on`, async ({ page }) => {
    await page.addInitScript((kind) => {
      if (kind === 'blocked') {
        indexedDB.open = () => {
          throw new DOMException('blocked for the test', 'SecurityError');
        };
      } else {
        IDBObjectStore.prototype.put = () => {
          throw new DOMException('full for the test', 'QuotaExceededError');
        };
      }
    }, failure);
    await startWithFakeCore(page);
    await startNew(page);
    await translateFirst(page, 'ett');
    await expect(warning(page)).toContainText('not being kept in this browser');
    await expect(warning(page)).toContainText(failure === 'full' ? 'full' : 'blocks');
    await expect(kept(page)).toBeHidden();
    await textBox(page).press('Control+Enter');
    await expect(warning(page)).toBeVisible();
    expect(await warnsOnLeaving(page)).toBeTruthy();
    const { bytes } = await downloadFrom(page, 'strings.xml');
    expect(bytes.toString()).toContain('>ett<');
  });
}

test('keeps the finished marks of texts left in English', async ({ page }) => {
  const names = await translatableNames();
  await startWithFakeCore(page);
  await openWith(page, []);
  await row(page, names[0] ?? '').click();
  await page.getByRole('button', { name: /^Same in / }).click();
  await expect(kept(page)).toBeVisible();
  // A reload returns to the translation that was open.
  await page.reload();
  await expect(progress(page)).toHaveText(await progressLine(1));
});

test('a click that gives the window the focus is not lost', async ({ page }) => {
  await startWithFakeCore(page);
  await startNew(page);
  await translateFirst(page, 'ett');
  await expect(kept(page)).toBeVisible();
  await page.getByRole('button', { name: 'Back to all translations' }).click();
  await page.reload();
  await startWithFakeCore(page);
  const button = savedList(page).getByRole('button', { name: 'Continue' });
  const before = await button.elementHandle();
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  // Listing again is quick, and leaves the same button in place when nothing differs.
  await page.waitForTimeout(500);
  expect(await before?.evaluate((element) => element.isConnected)).toBe(true);
});

test('saving now does not claim to have saved what was not changed', async ({ page }) => {
  await startWithFakeCore(page);
  await startNew(page);
  await page.keyboard.press('Control+s');
  await expect(page.getByRole('status').filter({ hasText: 'Nothing has been changed yet' })).toBeVisible();
  await translateFirst(page, 'ett');
  await textBox(page).press('Control+s');
  // The automatic write may have come first, and then there was nothing left to write.
  const saved = page.getByRole('status').filter({ hasText: /Saved in this browser|already saved in this browser/ });
  await expect(saved).toBeVisible();
});
