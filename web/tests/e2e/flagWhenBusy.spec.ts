import { expect, test } from '@playwright/test';
import { startWithFakeCore } from './startWithFakeCore';
import { newTranslation } from './starting';
import { openDetails } from './details';

// A browser makes a PNG with toBlob only when the page has nothing else to do, which can take seconds.
test('a chosen flag does not wait for the browser to be idle', async ({ page }) => {
  await page.addInitScript(() => {
    HTMLCanvasElement.prototype.toBlob = () => undefined;
  });
  await startWithFakeCore(page);
  await newTranslation(page);
  await openDetails(page);
  await page.getByRole('button', { name: 'Sweden' }).click();
  await expect(page.getByAltText('Chosen flag')).toBeVisible();
});
