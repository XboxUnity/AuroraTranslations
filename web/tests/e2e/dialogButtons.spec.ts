import { expect, test } from '@playwright/test';

test('every dialog closes on the left and goes on on the right', async ({ page }) => {
  await page.goto('./');
  await expect(page.getByRole('button', { name: 'Start a new one' })).toBeVisible();
  const rows = await page.locator('dialog:has(.row)').evaluateAll((dialogs) =>
    dialogs.map((element) => {
      const dialog = element as HTMLDialogElement;
      dialog.showModal();
      const row = dialog.querySelector('.row') as HTMLElement;
      const shown = [...row.children].filter((child) => child.getClientRects().length > 0);
      const edges = row.getBoundingClientRect();
      const first = shown[0]?.getBoundingClientRect();
      const last = shown.at(-1)?.getBoundingClientRect();
      dialog.close();
      return {
        id: dialog.id,
        first: shown[0]?.textContent,
        fromLeft: Math.round((first?.left ?? Number.NaN) - edges.left),
        fromRight: Math.round(edges.right - (last?.right ?? Number.NaN)),
      };
    }),
  );
  expect(rows.map(({ id, first }) => [id, first])).toEqual([
    ['new-translation', 'Cancel'],
    ['confirm', 'Keep my work'],
    ['open-choice', 'Cancel'],
    ['upgrade', 'Cancel'],
    ['newer', 'Go on with mine'],
    ['share', 'Close'],
  ]);
  for (const { id, fromLeft, fromRight } of rows) {
    expect([id, fromLeft, fromRight]).toEqual([id, 0, 0]);
  }
});

test('the cross in the corner closes a dialog as Cancel does', async ({ page }) => {
  await page.goto('./');
  await page.getByRole('button', { name: 'Start a new one' }).click();
  const dialog = page.getByRole('dialog', { name: 'Start a new translation' });
  // The language that has to be chosen does not hold it back.
  await dialog.getByRole('button', { name: 'Close' }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole('button', { name: 'Start a new one' })).toBeVisible();
});
