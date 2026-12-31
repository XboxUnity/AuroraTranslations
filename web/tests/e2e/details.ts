import type { Page } from '@playwright/test';

const panel = (page: Page) => page.getByRole('dialog', { name: 'Details and flag' });

export async function openDetails(page: Page): Promise<void> {
  if (!(await panel(page).isVisible())) {
    await page.getByRole('button', { name: 'Details and flag' }).click();
  }
}

export async function closeDetails(page: Page): Promise<void> {
  await panel(page).getByRole('button', { name: 'Close', exact: true }).click();
}

/** Types or chooses `value` in a field of the details, which are closed again. */
export async function setDetail(page: Page, label: string, value: string): Promise<void> {
  await openDetails(page);
  const field = panel(page).getByLabel(label, { exact: true });
  if (label === 'Language code') {
    await field.selectOption(value);
  } else {
    await field.fill(value);
  }
  await closeDetails(page);
}
