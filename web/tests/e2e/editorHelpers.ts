import { expect } from '@playwright/test';
import type { Page } from '@playwright/test';
import type { Source } from '../../src/core/source';
import { EditorModel } from '../../src/editor/editorModel';
import { fakeCore } from '../fakeCore';
import { choose, completeSource, englishTexts, packFile } from './files';
import { newTranslation } from './starting';

/** The names of the rows with something to translate, in file order. */
export async function translatableNames(): Promise<string[]> {
  const english = await englishTexts();
  const showHidden = false;
  const descending = false;
  return new EditorModel({ english, texts: english })
    .rows({ section: null, search: '', only: null, showHidden, sortBy: 'file', descending })
    .map((row) => row.name);
}

/** The names of the texts that are counted, which leaves out some that have a row. */
export async function countedNames(): Promise<string[]> {
  const english = await englishTexts();
  const counted = new Set(
    fakeCore
      .textStates(english, english, [], [])
      .filter((state) => state.counted)
      .map((state) => state.name),
  );
  return (await translatableNames()).filter((name) => counted.has(name));
}

/** The progress line when `done` of the counted texts are translated. */
export async function progressLine(done: number): Promise<string> {
  const all = (await countedNames()).length;
  return `${Math.floor((done * 100) / all)}%, ${(all - done).toLocaleString('en-US')} left`;
}

export const row = (page: Page, name: string) => page.locator(`.editor-row[data-name="${name}"]`);

export const textBox = (page: Page) => page.getByRole('textbox', { name: /^Translation/ });

export const progress = (page: Page) => page.getByTestId('progress');

export async function startNew(page: Page): Promise<void> {
  await newTranslation(page);
  await expect(progress(page)).toContainText(' left');
}

/** Opens a complete translation, with `texts` in place of the English ones. */
export async function openWith(page: Page, texts: [string, string][]): Promise<Source> {
  const source = await completeSource();
  const changed = new Map(texts);
  source.strings = source.strings.map(([name, text]) => [name, changed.get(name) ?? text]);
  await choose(page, packFile('open.xzp', source));
  await expect(progress(page)).toContainText(' left');
  return source;
}
