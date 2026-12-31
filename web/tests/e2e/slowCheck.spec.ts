import { expect, test } from '@playwright/test';
import { setDetail } from './details';
import { choose, completeSource, packFile } from './files';

/** The fake core, with a check that takes longer than a screen frame or two. */
const ENTRY = `
import { startApp } from '/src/app.ts';
import { fakeCore } from '/tests/fakeCore.ts';
const check = (source, english, folder) => {
  const until = performance.now() + 60;
  while (performance.now() < until) {}
  return fakeCore.check(source, english, folder);
};
startApp(document.querySelector('#app'), { ...fakeCore, check });
`;

test('checks after a pause when checking is slow, and before any download', async ({ page }) => {
  await page.route(/\/src\/main\.ts/, (route) => route.fulfill({ contentType: 'text/javascript', body: ENTRY }));
  await page.goto('/');
  await choose(page, packFile('good.xzp', await completeSource()));
  const count = page.getByTestId('problem-count');
  const download = page.locator('#download-pack');
  await expect(count).toHaveText('No problems');
  // The check has not run yet when the typing is done.
  const summary = await page.evaluate(() => {
    const field = document.querySelector<HTMLInputElement>('input[name="translator"]');
    if (field !== null) {
      field.value = '';
      field.dispatchEvent(new Event('input', { bubbles: true }));
    }
    return document.querySelector('#problem-count')?.textContent;
  });
  expect(summary).toBe('No problems');
  await expect(count).toContainText('error');

  await setDetail(page, 'Translator', 'Nils');
  await expect(count).toHaveText('No problems');
  let downloads = 0;
  page.on('download', () => {
    downloads += 1;
  });
  // Pressed before the pause is over.
  await page.evaluate(() => {
    const field = document.querySelector<HTMLInputElement>('input[name="translator"]');
    if (field !== null) {
      field.value = '';
      field.dispatchEvent(new Event('input', { bubbles: true }));
    }
    document.querySelector<HTMLButtonElement>('#download-pack')?.click();
  });
  await expect(download).toBeDisabled();
  expect(downloads).toBe(0);
});
