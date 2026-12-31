import { expect, test, type Page } from '@playwright/test';
import { row, startNew, textBox, translatableNames } from './editorHelpers';
import { startWithFakeCore } from './startWithFakeCore';

const SCREEN = { width: 1440, height: 900 };
const NARROW = { width: 800, height: 900 };
const PHONE = { width: 390, height: 844 };
const USUAL = 440;
const SMALLEST = 320;
const LIST_SMALLEST = 460;
const DRAGGED = 160;
const KEY_STEP = 20;
const ROUNDING = 1;

const divider = (page: Page) => page.getByRole('separator', { name: 'Width of the right side' });

async function width(page: Page, selector: string): Promise<number> {
  return (await page.locator(selector).boundingBox())?.width ?? 0;
}

const near = async (page: Page, selector: string, wanted: number) => {
  expect(Math.abs((await width(page, selector)) - wanted)).toBeLessThanOrEqual(ROUNDING);
};

/** Moves the border by `distance`, to the left when it is negative. */
async function drag(page: Page, distance: number): Promise<void> {
  const box = await divider(page).boundingBox();
  const x = (box?.x ?? 0) + (box?.width ?? 0) / 2;
  const y = (box?.y ?? 0) + (box?.height ?? 0) / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + distance, y, { steps: 5 });
  await page.mouse.up();
}

test.beforeEach(async ({ page }) => {
  await page.setViewportSize(SCREEN);
  await startWithFakeCore(page);
  await startNew(page);
  await row(page, (await translatableNames())[0] ?? '').click();
});

test('dragging the border makes the right side wider, and a reload keeps it', async ({ page }) => {
  await near(page, '.editor-detail', USUAL);
  await textBox(page).fill('Min text');
  await drag(page, -DRAGGED);
  await near(page, '.editor-detail', USUAL + DRAGGED);
  await expect(textBox(page)).toHaveValue('Min text');
  await expect(divider(page)).toHaveAttribute('aria-valuenow', String(USUAL + DRAGGED));
  await page.reload();
  // It goes back to the translation that was open.
  await expect(textBox(page).or(page.locator('.editor-none')).first()).toBeAttached();
  await near(page, '.editor-detail', USUAL + DRAGGED);
});

test('both sides keep enough room, also when the window gets smaller', async ({ page }) => {
  await drag(page, SCREEN.width);
  await near(page, '.editor-detail', SMALLEST);
  await drag(page, -SCREEN.width);
  await near(page, '.editor-list', LIST_SMALLEST);
  await page.setViewportSize(NARROW);
  await near(page, '.editor-list', LIST_SMALLEST);
  await page.setViewportSize(SCREEN);
  await near(page, '.editor-list', LIST_SMALLEST);
});

test('the arrow keys move the border, and a double click brings the usual width back', async ({ page }) => {
  await divider(page).focus();
  await page.keyboard.press('ArrowLeft');
  await near(page, '.editor-detail', USUAL + KEY_STEP);
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  await near(page, '.editor-detail', USUAL - KEY_STEP);
  await divider(page).dblclick();
  await near(page, '.editor-detail', USUAL);
});

test('there is no border to move on a phone', async ({ page }) => {
  await page.setViewportSize(PHONE);
  await expect(divider(page)).toBeHidden();
});
