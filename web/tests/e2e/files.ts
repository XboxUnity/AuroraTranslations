/// <reference types="node" />
import { readFile } from 'node:fs/promises';
import type { Download, Page } from '@playwright/test';
import type { Source } from '../../src/core/source';
import { fakeCore } from '../fakeCore';

export const englishXml = new URL('../../../translations/0.7/EN-US.xml', import.meta.url);

export async function englishTexts(): Promise<[string, string][]> {
  return fakeCore.readStrings('EN-US.xml', await readFile(englishXml));
}

/** A translation without problems. */
export async function completeSource(): Promise<Source> {
  return {
    details: { language: 'Swedish', displayName: 'svenska', code: 'sv-SE', translator: 'Sopor', version: '0.7' },
    strings: await englishTexts(),
    flag: new Uint8Array([1, 2, 3]),
  };
}

export function packFile(name: string, source: Source) {
  return { name, mimeType: 'application/octet-stream', buffer: Buffer.from(fakeCore.buildPack(source)) };
}

export function textFile(name: string, content: string) {
  return { name, mimeType: 'text/plain', buffer: Buffer.from(content) };
}

export async function choose(page: Page, file: ReturnType<typeof textFile>): Promise<void> {
  await page.getByTestId('open-input').setInputFiles(file);
}

/** The heading over the open translation, whose tooltip is the name of the opened file. */
export const openedFile = (page: Page) => page.locator('#file-name');

export async function downloadFrom(page: Page, buttonName: string): Promise<{ download: Download; bytes: Buffer }> {
  const waiting = page.waitForEvent('download');
  const button = page.locator('#export-menu').getByRole('button', { name: buttonName });
  if (!(await page.locator('#export-menu').isVisible())) {
    await page.getByRole('button', { name: 'Export', exact: true }).click();
  }
  await button.click();
  const download = await waiting;
  return { download, bytes: await readFile(await download.path()) };
}
