import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { completeSource, packFile } from './files';
import { startWithFakeCore } from './startWithFakeCore';
import { setDetail } from './details';

const PACK = '**/0.7/sv-SE_Sopor.xzp';

/** Publishes the Swedish translation with `link` as its link, so that each one is a different pack. */
async function publish(page: Page, link: string) {
  const source = await completeSource();
  source.details.source = link;
  const list = [{ version: '0.7', folder: 'sv-SE_Sopor', file: 'sv-SE_Sopor.xzp', details: source.details }];
  await page.route('**/translations.json', (route) => route.fulfill({ json: { usuallySame: {}, translations: list } }));
  const { buffer } = packFile('pack.xzp', source);
  await page.route(PACK, (route) => route.fulfill({ body: buffer }));
}

const link = (page: Page) => page.getByLabel('Link (optional)');
const question = (page: Page) => page.getByRole('dialog').filter({ hasText: 'A newer version' });
const sharing = (page: Page) => page.getByRole('dialog', { name: 'Share your translation' });
const share = (page: Page) => page.getByRole('button', { name: 'Share', exact: true });

/** Continues the published translation, adds a change of one's own and waits until it is kept. */
async function continueIt(page: Page) {
  await publish(page, 'https://example.org/first');
  await startWithFakeCore(page);
  await page.locator('#published-version').selectOption('0.7');
  await page.getByRole('button', { name: 'Swedish by Sopor' }).click();
  await setDetail(page, 'Link (optional)', 'https://example.org/mine');
  await expect(page.getByTestId('kept')).toBeVisible();
}

async function resume(page: Page) {
  await page.reload();
  await expect(link(page)).toHaveValue('https://example.org/mine');
}

test('asks nothing while the published one is unchanged', async ({ page }) => {
  await continueIt(page);
  await share(page).click();
  await expect(sharing(page)).toBeVisible();
  await expect(question(page)).toBeHidden();
});

test('says that a newer version was published, when the work is continued and before sharing', async ({ page }) => {
  await continueIt(page);
  await publish(page, 'https://example.org/second');
  await resume(page);
  // Said in a notice, which nothing waits for.
  const notice = page.getByTestId('newer-notice');
  await expect(notice).toContainText('since you started');
  await expect(notice).toContainText('replace its texts');
  await expect(question(page)).toBeHidden();
  await expect(link(page)).toHaveValue('https://example.org/mine');

  await share(page).click();
  await expect(question(page)).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(question(page)).toBeHidden();
  await expect(sharing(page)).toBeHidden();
  await share(page).click();
  await question(page).getByRole('button', { name: 'Go on with mine' }).click();
  await expect(sharing(page)).toBeVisible();
  await sharing(page).getByRole('button', { name: 'Close' }).first().click();

  await share(page).click();
  await question(page).getByRole('button', { name: 'Open the published one' }).click();
  // The work has changes of its own, which opening another one asks about.
  await page.getByRole('button', { name: 'Open it' }).click();
  await expect(link(page)).toHaveValue('https://example.org/second');
  await expect(sharing(page)).toBeHidden();
  // Both are kept.
  await setDetail(page, 'Link (optional)', 'https://example.org/third');
  await page.getByRole('button', { name: 'Back to all translations' }).click();
  await expect(page.getByRole('list', { name: 'Translations kept in this browser' }).getByRole('listitem')).toHaveCount(2);
});

test('does not stand in the way when it cannot be checked', async ({ page }) => {
  await continueIt(page);
  await page.route(PACK, (route) => route.abort());
  await resume(page);
  await share(page).click();
  await expect(sharing(page)).toBeVisible();
  await expect(question(page)).toBeHidden();
});

test('asks nothing when what was published is the translator\'s own', async ({ page, context }) => {
  await context.route(/^https:\/\/([a-z]+\.)?github\.com\//, (route) =>
    route.fulfill({ contentType: 'text/html', body: '<p>GitHub stand-in</p>' }),
  );
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await continueIt(page);
  await share(page).click();
  await sharing(page).getByRole('button', { name: 'Copy and open GitHub' }).click();
  await expect(sharing(page)).toContainText('Copied.');
  await sharing(page).getByRole('button', { name: 'Close' }).first().click();
  // Work goes on after sharing, and then what was shared is published.
  await setDetail(page, 'Link (optional)', 'https://example.org/more');
  await page.locator('.editor-row').first().click();
  await page.keyboard.press('Control+s');
  await expect(page.getByRole('status')).toContainText('aved in this browser');
  await publish(page, 'https://example.org/mine');
  await page.reload();
  await expect(link(page)).toHaveValue('https://example.org/more');
  await share(page).click();
  await expect(sharing(page)).toBeVisible();
  await expect(question(page)).toBeHidden();
  await sharing(page).getByRole('button', { name: 'Close' }).first().click();

  // That became the starting point, so what someone else publishes after it is asked about.
  await publish(page, 'https://example.org/theirs');
  await share(page).click();
  await expect(question(page)).toBeVisible();
});
