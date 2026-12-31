import type { Page } from '@playwright/test';

/** What a new translation is in, unless a test is about another language. */
const LANGUAGE = 'sv-SE';

/** Starts a new translation from the start screen, for the latest version unless one is given. */
export async function newTranslation(page: Page, version?: string): Promise<void> {
  await page.getByRole('button', { name: 'Start a new one' }).click();
  const dialog = page.getByRole('dialog', { name: 'Start a new translation' });
  if (version !== undefined) {
    await dialog.getByLabel('Aurora version').selectOption(version);
  }
  await dialog.getByLabel('Language').selectOption(LANGUAGE);
  await dialog.getByRole('button', { name: 'Start', exact: true }).click();
}
