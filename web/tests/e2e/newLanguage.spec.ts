import { expect, test } from '@playwright/test';
import { openDetails } from './details';
import { startWithFakeCore } from './startWithFakeCore';

test('a new translation asks for the language, which fills in its details', async ({ page }) => {
  await startWithFakeCore(page);
  await page.getByRole('button', { name: 'Start a new one' }).click();
  const dialog = page.getByRole('dialog', { name: 'Start a new translation' });
  const language = dialog.getByLabel('Language');
  await expect(language).toBeFocused();
  // Nothing starts without a language.
  await dialog.getByRole('button', { name: 'Start', exact: true }).click();
  await expect(dialog).toBeVisible();
  await language.selectOption('fi-FI');
  await dialog.getByRole('button', { name: 'Start', exact: true }).click();
  await expect(page.locator('#file-name')).toHaveText('Finnish');
  await openDetails(page);
  await expect(page.getByLabel('Language code')).toHaveValue('fi-FI');
  await expect(page.getByLabel('Language (in English)')).toHaveValue('Finnish');
  await expect(page.locator('#workspace')).toHaveAttribute('data-unsaved', 'false');
});

test('offers the languages that the chosen version loads, and can be cancelled', async ({ page }) => {
  await startWithFakeCore(page);
  await page.getByRole('button', { name: 'Start a new one' }).click();
  const dialog = page.getByRole('dialog', { name: 'Start a new translation' });
  const language = dialog.getByLabel('Language');
  const note = dialog.getByText('only loads the languages');
  await language.selectOption('sv-SE');
  await expect(note).toBeHidden();
  await dialog.getByLabel('Aurora version').selectOption('0.1');
  await expect(language).toHaveValue('sv-SE');
  await expect(language.locator('option[value="fi-FI"]')).toHaveCount(0);
  await expect(note).toBeVisible();
  await dialog.getByLabel('Aurora version').selectOption('0.7');
  await language.selectOption('fi-FI');
  await dialog.getByLabel('Aurora version').selectOption('0.1');
  await expect(language).toHaveValue('');
  await dialog.getByRole('button', { name: 'Cancel' }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole('heading', { name: 'Choose a language to work on' })).toBeVisible();
});
