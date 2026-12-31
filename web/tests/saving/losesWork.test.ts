import { describe, expect, test } from 'vitest';
import { losesWork } from '../../src/saving/losesWork';

const english: [string, string][] = [
  ['A.one', 'One'],
  ['A.two', 'Two'],
];
const details = { language: '', displayName: '', code: '', translator: '', version: '0.7' };
const untouched = { english, finished: [], unsaved: true, source: { details, strings: english, flag: new Uint8Array() } };
const { source } = untouched;

describe('losesWork', () => {
  test('nothing is lost of a new translation as it started, nor of one that was exported', () => {
    expect(losesWork(untouched)).toBe(false);
    const translated = { ...source, strings: [['A.one', 'Ett']] as [string, string][] };
    expect(losesWork({ ...untouched, source: translated, unsaved: false })).toBe(false);
  });

  test('a text, a mark, a detail or a flag that was not exported is lost', () => {
    expect(losesWork({ ...untouched, source: { ...source, strings: [['A.one', 'Ett']] } })).toBe(true);
    expect(losesWork({ ...untouched, finished: ['A.one'] })).toBe(true);
    expect(losesWork({ ...untouched, source: { ...source, details: { ...details, translator: 'Nils' } } })).toBe(true);
    expect(losesWork({ ...untouched, source: { ...source, flag: new Uint8Array([1]) } })).toBe(true);
  });
});
