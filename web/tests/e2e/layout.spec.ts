import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { choose, completeSource, openedFile, packFile, textFile } from './files';
import { startWithFakeCore } from './startWithFakeCore';
import { openDetails } from './details';

const DARK_BACKGROUND = 'rgb(15, 19, 18)';
const LIGHT_BACKGROUND = 'rgb(243, 246, 245)';
const NARROW = { width: 400, height: 800 };
const WIDE = { width: 1280, height: 800 };

async function chooseTheme(page: Page, theme: 'Light' | 'Dark' | 'As the system'): Promise<void> {
  await page.getByRole('button', { name: 'Theme' }).click();
  await page.getByRole('button', { name: theme, exact: true }).click();
}

const background = (page: Page) => page.evaluate(() => getComputedStyle(document.body).backgroundColor);

test('follows the computer at first, and remembers the switch', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await startWithFakeCore(page);
  expect(await background(page)).toBe(DARK_BACKGROUND);
  await chooseTheme(page, 'Light');
  expect(await background(page)).toBe(LIGHT_BACKGROUND);
  await page.reload();
  expect(await background(page)).toBe(LIGHT_BACKGROUND);
});

test('has the remembered theme before the page script runs', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('theme', 'dark'));
  await page.route(/\/src\/main\.ts/, (route) => route.fulfill({ contentType: 'text/javascript', body: '' }));
  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto('/');
  expect(await background(page)).toBe(DARK_BACKGROUND);
});

test('the switch works when storage is blocked', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') {
      errors.push(message.text());
    }
  });
  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', {
      get() {
        throw new DOMException('blocked', 'SecurityError');
      },
    });
  });
  await page.emulateMedia({ colorScheme: 'light' });
  await startWithFakeCore(page);
  await chooseTheme(page, 'Dark');
  expect(await background(page)).toBe(DARK_BACKGROUND);
  expect(errors).toEqual([]);
});

test('fits 400 pixels without scrolling sideways', async ({ page }) => {
  await page.setViewportSize(NARROW);
  await startWithFakeCore(page);
  const source = await completeSource();
  source.strings = source.strings.slice(1);
  await choose(page, packFile('a-very-long-file-name-for-a-narrow-screen-sv-SE_Sopor.xzp', source));
  await openDetails(page);
  await expect(page.getByRole('button', { name: 'Sweden' })).toBeAttached();
  // The page scrolls in its own box, above the status line.
  const overflow = await page.locator('#workspace').evaluate((element) => element.scrollWidth - element.clientWidth);
  expect(overflow).toBe(0);
});

test('a flag can be chosen with the keyboard alone', async ({ page }) => {
  await startWithFakeCore(page);
  await page.getByRole('button', { name: 'Start a new one' }).focus();
  await page.keyboard.press('Enter');
  const dialog = page.getByRole('dialog', { name: 'Start a new translation' });
  await dialog.getByLabel('Language').selectOption('sv-SE');
  await dialog.getByRole('button', { name: 'Start', exact: true }).focus();
  await page.keyboard.press('Enter');
  await page.getByRole('button', { name: 'Details and flag' }).focus();
  await page.keyboard.press('Enter');
  await page.getByLabel('Search flags').focus();
  await page.keyboard.type('united');
  await page.keyboard.press('Tab');
  const first = page.getByRole('button', { name: 'United Arab Emirates' });
  await expect(first).toBeFocused();
  await page.keyboard.press('ArrowRight');
  const second = page.locator(':focus');
  await expect(second).toHaveAccessibleName(/United/);
  await expect(first).not.toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByAltText('Chosen flag')).toBeVisible();
  // The grid is one tab stop, so Tab leaves it at once.
  await page.keyboard.press('Tab');
  await expect(page.getByLabel('Or use your own image')).toBeFocused();
});

test('follows the computer again when asked to', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await startWithFakeCore(page);
  await chooseTheme(page, 'Light');
  await chooseTheme(page, 'As the system');
  expect(await background(page)).toBe(DARK_BACKGROUND);
  await page.emulateMedia({ colorScheme: 'light' });
  expect(await background(page)).toBe(LIGHT_BACKGROUND);
});

test('the header lines up with the content on a wide screen', async ({ page }) => {
  await page.setViewportSize(WIDE);
  await startWithFakeCore(page);
  const edges = async (selector: string) => {
    const box = await page.locator(selector).first().boundingBox();
    return [box?.x, (box?.x ?? 0) + (box?.width ?? 0)];
  };
  const [contentLeft, contentRight] = await edges('main section:visible');
  expect((await edges('.start-head h1'))[0]).toBe(contentLeft);
  expect((await edges('#start-theme-button'))[1]).toBe(contentRight);
});

test('a message lies over the page without moving anything, and goes by itself', async ({ page }) => {
  await page.setViewportSize(WIDE);
  await startWithFakeCore(page);
  await choose(page, packFile('a.xzp', await completeSource()));
  await expect(openedFile(page)).toHaveAttribute('title', 'a.xzp');
  const toast = page.locator('#toast');
  await expect(toast).toHaveCSS('opacity', '0');
  const place = () => page.locator('#workspace').boundingBox();
  const before = await place();
  expect((before?.y ?? 0) + (before?.height ?? 0)).toBe(WIDE.height);
  await page.locator('.editor-row').first().click();
  await page.keyboard.press('Control+s');
  await expect(page.getByRole('status').filter({ hasText: 'Nothing has been changed yet' })).toBeVisible();
  await expect(toast).toHaveCSS('opacity', '1');
  expect(await place()).toEqual(before);
  await expect(toast).toHaveCSS('opacity', '0', { timeout: 12_000 });
});

test('a message about a failure stays until it is closed', async ({ page }) => {
  await page.clock.install();
  await startWithFakeCore(page);
  await choose(page, textFile('broken.xzp', 'rubbish'));
  const status = page.getByRole('status');
  await expect(status).toContainText('broken.xzp');
  await page.clock.runFor(60_000);
  await expect(status).toContainText('broken.xzp');
  await page.getByRole('button', { name: 'Close this message' }).click();
  await expect(status).toBeEmpty();
});

test('the keyboard scrolls the start screen from the beginning', async ({ page }) => {
  await startWithFakeCore(page);
  await page.setViewportSize({ width: NARROW.width, height: 300 });
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Choose a language to work on' })).toBeVisible();
  const scrolled = () => page.locator('#start').evaluate((element) => element.scrollTop);
  await page.keyboard.press('PageDown');
  await expect.poll(scrolled).toBeGreaterThan(0);
});
