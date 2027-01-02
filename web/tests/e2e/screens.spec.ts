import { expect, test } from '@playwright/test';
import { row, startNew, textBox, translatableNames } from './editorHelpers';
import { startWithFakeCore } from './startWithFakeCore';
import { setDetail } from './details';
import { downloadFrom } from './files';
import { SCRIPTS_PAGE } from '../../src/scriptsPage';

test('the back button leads to the start and keeps the work', async ({ page }) => {
  const [first = ''] = await translatableNames();
  await startWithFakeCore(page);
  await startNew(page);
  await setDetail(page, 'Translator', 'Nils');
  await page.goBack();
  const card = page.getByRole('list', { name: 'Translations kept in this browser' }).getByRole('listitem');
  await expect(card).toHaveCount(1);
  await expect(card).toContainText('by Nils, 0.7');
  await expect(card).toContainText('left');
  await card.getByRole('button', { name: 'Continue' }).click();
  await expect(page.getByLabel('Translator')).toHaveValue('Nils');
  await row(page, first).click();
  await textBox(page).fill('ett');
  await page.getByRole('button', { name: 'Back to all translations' }).click();
  await expect(page.getByRole('heading', { name: 'Your translations' })).toBeVisible();
});

test('a reload returns to the open translation when it is kept', async ({ page }) => {
  await startWithFakeCore(page);
  await startNew(page);
  await setDetail(page, 'Translator', 'Nils');
  await expect(page.getByTestId('kept')).toBeVisible();
  await page.reload();
  await expect(page.getByLabel('Translator')).toHaveValue('Nils');
  await page.goBack();
  await expect(page.getByRole('heading', { name: 'Choose a language to work on' })).toBeVisible();
});

test('a reload of a translation that was never changed shows the start', async ({ page }) => {
  await startWithFakeCore(page);
  await startNew(page);
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Choose a language to work on' })).toBeVisible();
  await expect(page.getByLabel('Translator')).toBeHidden();
});

test('a translation that was exported or never changed is deleted without asking', async ({ page }) => {
  await startWithFakeCore(page);
  await startNew(page);
  await setDetail(page, 'Translator', 'Nils');
  await downloadFrom(page, 'Source files');
  await page.getByRole('button', { name: 'Back to all translations' }).click();
  const remove = page.getByRole('button', { name: /^Delete .* from this browser$/ });
  await remove.click();
  await expect(page.getByRole('heading', { name: 'Your translations' })).toBeHidden();
  await startNew(page);
  await page.getByRole('button', { name: 'Back to all translations' }).click();
  await remove.click();
  await expect(page.getByRole('heading', { name: 'Your translations' })).toBeHidden();
});

test('deleting the open translation closes it', async ({ page }) => {
  await startWithFakeCore(page);
  await startNew(page);
  await setDetail(page, 'Translator', 'Nils');
  await expect(page.getByTestId('kept')).toBeVisible();
  await page.getByRole('button', { name: 'Back to all translations' }).click();
  await page.getByRole('button', { name: /^Delete .* from this browser$/ }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Delete it' }).click();
  await expect(page.getByRole('heading', { name: 'Your translations' })).toBeHidden();
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Your translations' })).toBeHidden();
});

test('the start links to the other Aurora site and marks this one', async ({ page }) => {
  await startWithFakeCore(page);
  const sites = page.getByRole('navigation', { name: 'Aurora sites' });
  await expect(sites.getByRole('link', { name: 'Scripts' })).toHaveAttribute('href', SCRIPTS_PAGE);
  await expect(sites.getByText('Translations')).toHaveAttribute('aria-current', 'page');
  // On a phone the links stay on one line.
  const wide = await sites.boundingBox();
  await page.setViewportSize({ width: 390, height: 844 });
  expect((await sites.boundingBox())?.height).toBe(wide?.height);
});
