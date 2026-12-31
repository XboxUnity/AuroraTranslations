import { expect, test } from '@playwright/test';
import type { BrowserContext, Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { choose, completeSource, packFile } from './files';
import { startWithFakeCore } from './startWithFakeCore';
import { newTranslation } from './starting';
import { setDetail } from './details';

/** Answers for GitHub, so that nothing is ever sent there. Returns what was asked for. */
async function interceptGitHub(context: BrowserContext): Promise<string[]> {
  const asked: string[] = [];
  await context.route(/^https:\/\/([a-z]+\.)?github\.com\//, (route) => {
    asked.push(route.request().url());
    return route.fulfill({ contentType: 'text/html', body: '<p>GitHub stand-in</p>' });
  });
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  return asked;
}

const share = (page: Page) => page.getByRole('button', { name: 'Share', exact: true });
const dialog = (page: Page) => page.getByRole('dialog', { name: 'Share your translation' });

async function openComplete(page: Page, translator = 'Sopor') {
  await startWithFakeCore(page);
  const source = await completeSource();
  source.details.translator = translator;
  await choose(page, packFile('a.xzp', source));
}

test('cannot share while there are errors', async ({ page }) => {
  await startWithFakeCore(page);
  await newTranslation(page);
  await expect(share(page)).toBeDisabled();
  await expect(share(page)).toHaveAccessibleDescription('Fix the errors under Problems to share it.');
});

test('explains first, then copies the text and opens the prepared issue', async ({ page, context }) => {
  const asked = await interceptGitHub(context);
  await openComplete(page);
  await share(page).click();
  for (const words of ['free GitHub account', 'Paste', 'Submit', 'Nothing is sent until']) {
    await expect(dialog(page)).toContainText(words);
  }
  expect(asked).toEqual([]);
  const opened = context.waitForEvent('page');
  await dialog(page).getByRole('button', { name: 'Copy and open GitHub' }).click();
  await (await opened).waitForLoadState();
  expect(asked).toHaveLength(1);
  const url = new URL(asked[0] ?? '');
  expect(url.pathname).toBe('/XboxUnity/AuroraTranslations/issues/new');
  expect(url.searchParams.get('title')).toBe('Translation: Swedish (0.7)');
  await page.bringToFront();
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  expect(copied).toContain('-----BEGIN AURORA TRANSLATION');
  await expect(dialog(page)).toContainText('Copied.');
  await expect(dialog(page).getByRole('button', { name: 'Copy and open GitHub' })).toBeEnabled();
});

test('shows the text and offers a file when copying is blocked', async ({ page, context }) => {
  const asked = await interceptGitHub(context);
  await page.addInitScript(() => {
    navigator.clipboard.writeText = () => Promise.reject(new DOMException('blocked', 'NotAllowedError'));
  });
  await openComplete(page);
  await share(page).click();
  await dialog(page).getByRole('button', { name: 'Copy and open GitHub' }).click();
  await expect(dialog(page).getByLabel('Your translation as text')).toHaveValue(/BEGIN AURORA/);
  const download = page.waitForEvent('download');
  await dialog(page).getByRole('button', { name: 'Save as a file' }).click();
  expect((await download).suggestedFilename()).toBe('sv-SE_Sopor.txt');
  await expect(dialog(page).getByRole('link', { name: 'Open the GitHub page' })).toBeVisible();
  expect(asked).toEqual([]);
});

test('saves a text that is too long for an issue as a file', async ({ page, context }) => {
  await interceptGitHub(context);
  // The fake core writes the details into the text, so a long link makes a long text.
  await openComplete(page);
  await setDetail(page, 'Link (optional)', `https://example.org/${'a'.repeat(70_000)}`);
  await share(page).click();
  await expect(dialog(page)).toContainText('too long to paste');
  const download = page.waitForEvent('download');
  const opened = context.waitForEvent('page');
  await dialog(page).getByRole('button', { name: 'Save the file and open GitHub' }).click();
  const file = await download;
  expect((await readFile(await file.path(), 'utf8')).length).toBeGreaterThan(65_000);
  await opened;
});
