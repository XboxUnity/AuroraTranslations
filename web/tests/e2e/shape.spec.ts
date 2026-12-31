import { expect, test, type Page } from '@playwright/test';
import { row, startNew, textBox, translatableNames } from './editorHelpers';
import { fromMenu } from './menus';
import { startWithFakeCore } from './startWithFakeCore';

const DESKTOP = { width: 1280, height: 800 };
const WIDTHS = [800, 1280, 1920];
const PHONE = { width: 390, height: 844 };
const TARGET_PX = 44;

/** What must stay where it is, whatever is filtered, chosen or said. */
const FIXED = [
  'header.bar',
  '#back-button',
  '#details-button',
  '.bar-progress',
  '#help-button',
  '#more-button',
  '#export-button',
  '#share-button',
  '.editor-tools',
  '.segmented [data-filter="problems"]',
  '.editor-list',
  '.editor-foot',
  '[data-action="choose-all"]',
  '[data-action="undo"]',
];
const NEXT = '[data-action="next"]';

async function open(page: Page) {
  await startWithFakeCore(page);
  await startNew(page);
  return translatableNames();
}

async function places(page: Page, selectors: string[]) {
  return page.evaluate(
    (wanted) =>
      Object.fromEntries(
        wanted.map((selector) => {
          const box = document.querySelector(selector)?.getBoundingClientRect();
          return [selector, box && [Math.round(box.x), Math.round(box.y), Math.round(box.width), Math.round(box.height)]];
        }),
      ),
    selectors,
  );
}

const sideways = (page: Page) =>
  page.evaluate(() =>
    Math.max(
      document.documentElement.scrollWidth - window.innerWidth,
      ...[...document.querySelectorAll('#workspace')].map((element) => element.scrollWidth - element.clientWidth),
    ),
  );

for (const width of WIDTHS) {
  test(`nothing moves when a filter, choice, count or message changes, ${width} wide`, async ({ page }) => {
    await page.setViewportSize({ width, height: DESKTOP.height });
    const names = await open(page);
    await row(page, names[0] ?? '').click();
    const fixed = await places(page, FIXED);
    const next = await places(page, [NEXT]);
    const same = async (what: string) => {
      expect(await places(page, FIXED), what).toEqual(fixed);
    };

    await textBox(page).fill('Something long enough to be said '.repeat(20));
    await same('typing');
    await row(page, names[1] ?? '').click();
    await same('another text');
    expect(await places(page, [NEXT])).toEqual(next);
    await row(page, names[3] ?? '').click({ modifiers: ['Shift'] });
    await same('several chosen');
    await page.getByRole('button', { name: 'Mark finished' }).click();
    await same('a message');
    for (const filter of [/^To do/, /^Finished/, /^Problems/, /^All/]) {
      await page.getByRole('button', { name: filter }).click();
      await same(String(filter));
    }
    await page.getByLabel('Search', { exact: true }).fill('nothing matches this');
    await same('an empty list');
    expect(await sideways(page)).toBeLessThanOrEqual(0);
  });
}

test('at 1280 x 800 the list, the text box and the button to go on are seen together, with the banner', async ({
  page,
}) => {
  await page.setViewportSize(DESKTOP);
  const names = await open(page);
  await row(page, names[0] ?? '').click();
  await textBox(page).fill('mine');
  await expect(page.getByTestId('unsaved')).toBeVisible();
  for (const part of [page.locator('.editor-list'), textBox(page), page.locator(NEXT)]) {
    await expect(part).toBeInViewport({ ratio: 1 });
  }
  expect((await page.locator('.editor-list').boundingBox())?.height).toBeGreaterThan(DESKTOP.height / 3);
  const scrolls = await page.evaluate(() =>
    [document.documentElement, document.querySelector('#workspace'), document.querySelector('.editor-detail')].map(
      (element) => (element?.scrollHeight ?? 0) - (element?.clientHeight ?? 0),
    ),
  );
  expect(Math.max(...scrolls)).toBeLessThanOrEqual(0);
});

test('on a phone the list and the text are a screen each, without sideways scrolling', async ({ page }) => {
  await page.setViewportSize(PHONE);
  const names = await open(page);
  expect(await sideways(page)).toBeLessThanOrEqual(0);
  // The list has room for several texts, with the banner shown too.
  expect((await page.locator('.editor-list').boundingBox())?.height).toBeGreaterThanOrEqual(PHONE.height / 3);
  await expect(textBox(page)).toBeHidden();
  await row(page, names[0] ?? '').click();
  await expect(textBox(page)).toBeVisible();
  await expect(page.locator('.editor-list')).toBeHidden();
  expect(await sideways(page)).toBeLessThanOrEqual(0);
  for (const selector of ['#back-button', '#help-button', '#export-button', '#share-button', NEXT]) {
    const box = await page.locator(selector).boundingBox();
    expect(box?.height, selector).toBeGreaterThanOrEqual(TARGET_PX);
  }
  await page.getByRole('button', { name: 'Back to the list' }).click();
  await expect(page.locator('.editor-list')).toBeVisible();
  for (const selector of ['#more-button', '[data-filter="todo"]', '[data-action="choose-all"]']) {
    const box = await page.locator(selector).boundingBox();
    expect(box?.height, selector).toBeGreaterThanOrEqual(TARGET_PX);
  }
});

test('brings up the help from anywhere and returns where one was', async ({ page }) => {
  const names = await open(page);
  await row(page, names[0] ?? '').click();
  await textBox(page).fill('half a sentence?');
  await expect(textBox(page)).toBeFocused();
  const guide = page.getByRole('dialog', { name: 'How to translate' });
  const shortcuts = page.getByRole('dialog', { name: 'Keyboard shortcuts' });
  await page.keyboard.press('F1');
  await expect(guide).toBeVisible();
  await page.keyboard.press('Shift+F1');
  await expect(shortcuts).toBeVisible();
  await expect(guide).toBeHidden();
  await page.keyboard.press('Escape');
  await expect(textBox(page)).toBeFocused();
  await expect(textBox(page)).toHaveValue('half a sentence?');
  await expect(shortcuts).toBeHidden();

  // Over a dialog, which stays open behind the help.
  await page.getByRole('button', { name: 'Details and flag' }).click();
  await page.getByLabel('Translator').focus();
  await page.keyboard.press('F1');
  await expect(guide).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog', { name: 'Details and flag' })).toBeVisible();
  await expect(page.getByLabel('Translator')).toBeFocused();
  await page.keyboard.press('Escape');

  await fromMenu(page, 'Help', 'Keyboard shortcuts');
  await expect(shortcuts).toBeVisible();
});

test('has the help on the start screen too', async ({ page }) => {
  await startWithFakeCore(page);
  await page.keyboard.press('?');
  await expect(page.getByRole('dialog', { name: 'Keyboard shortcuts' })).toBeVisible();
  await page.keyboard.press('Escape');
  await fromMenu(page, 'Help', 'How to translate');
  await expect(page.getByRole('dialog', { name: 'How to translate' })).toBeVisible();
});

test('shows one notice at a time, and brings back the closed one for a newly opened translation', async ({ page }) => {
  const names = await open(page);
  await row(page, names[0] ?? '').click();
  await textBox(page).fill('mine');
  const banner = page.getByTestId('unsaved');
  await expect(banner).toContainText(
    'Your changes are only kept in this browser. Export the source files to have your own copy.',
  );
  await page.locator('#unsaved-close').click();
  await expect(banner).toBeHidden();
  await textBox(page).fill('mine again');
  await expect(banner).toBeHidden();
  await expect(page.getByTestId('kept')).toBeVisible();
  // Opened again, as after the browser was closed.
  await page.reload();
  await expect(banner).toBeVisible();
});
