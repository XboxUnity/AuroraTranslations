import type { Page } from '@playwright/test';

const ENTRY = `
import { startApp } from '/src/app.ts';
import { fakeCore } from '/tests/fakeCore.ts';
startApp(document.querySelector('#app'), fakeCore);
`;

/** Opens the real index.html with the fake core in place of main.ts. */
export async function startWithFakeCore(page: Page): Promise<void> {
  await page.route(/\/src\/main\.ts/, (route) => route.fulfill({ contentType: 'text/javascript', body: ENTRY }));
  await page.goto('/');
}
