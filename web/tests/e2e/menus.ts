import type { Page } from '@playwright/test';

/** Opens a menu of the translating screen and returns the named choice in it. */
export async function fromMenu(page: Page, menu: 'Help' | 'More' | 'Export', choice: string): Promise<void> {
  await page.getByRole('button', { name: menu, exact: true }).click();
  await page.getByRole('group', { name: menu, exact: true }).getByRole('button', { name: choice }).click();
}
