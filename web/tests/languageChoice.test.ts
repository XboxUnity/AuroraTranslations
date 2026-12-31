import { expect, test } from 'vitest';
import type { Details } from '../src/core/details';
import { detailsForLanguage } from '../src/languageChoice';
import { LANGUAGES, languagesFor, languageWithCode } from '../src/languageList';
import type { LanguageEntry } from '../src/languageEntry';

const empty: Details = { language: '', displayName: '', code: '', translator: 'Nils', version: '0.7' };

function language(code: string): LanguageEntry {
  const entry = languageWithCode(code);
  if (entry === undefined) {
    throw new Error(`${code} is not in the list.`);
  }
  return entry;
}

test('a chosen language fills in its names', () => {
  expect(detailsForLanguage(empty, language('sv-SE'))).toEqual({
    code: 'sv-SE',
    language: 'Swedish',
    displayName: 'svenska (Sverige)',
  });
});

test('names that came with a language change with it, and typed ones stay', () => {
  const swedish = { ...empty, ...detailsForLanguage(empty, language('sv-SE')) };
  expect(detailsForLanguage(swedish, language('de-DE'))).toEqual({
    code: 'de-DE',
    language: 'German',
    displayName: 'Deutsch (Deutschland)',
  });
  expect(detailsForLanguage({ ...swedish, displayName: 'Skånska' }, language('de-DE'))).toEqual({
    code: 'de-DE',
    language: 'German',
  });
});

test('a code is found whatever its letter case', () => {
  expect(languageWithCode('SV-SE')?.name).toBe('Swedish');
  expect(languageWithCode('xx-XX')).toBeUndefined();
});

test('the old versions offer only what the console has, and no others offer their own codes', () => {
  const codes = (version: string) => languagesFor(version).map((entry) => entry.code);
  expect(codes('0.2')).toContain('zh-CHS');
  expect(codes('0.2')).not.toContain('he-IL');
  expect(codes('0.7')).toContain('he-IL');
  expect(codes('0.7')).not.toContain('zh-CHS');
});

test('every code is there once, and the names are in order', () => {
  expect(new Set(LANGUAGES.map((entry) => entry.code)).size).toBe(LANGUAGES.length);
  for (const version of ['0.1', '0.7']) {
    const names = languagesFor(version).map((entry) => entry.name);
    expect(names).toEqual([...names].sort((one, other) => one.localeCompare(other, 'en')));
  }
});
