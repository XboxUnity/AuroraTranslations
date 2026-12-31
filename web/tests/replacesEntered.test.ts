import { describe, expect, test } from 'vitest';
import type { Source } from '../src/core/source';
import { replacesEntered } from '../src/replacesEntered';

const details = { language: '', displayName: '', code: 'sv-SE', translator: '', version: '0.7' };
const source: Source = { details, strings: [], flag: new Uint8Array() };
const withFlag: Source = { ...source, flag: new Uint8Array([1]) };

describe('replacesEntered', () => {
  test('is false when only empty places are filled or nothing differs', () => {
    expect(replacesEntered(source, { details: { ...details, translator: 'Sopor' }, flag: new Uint8Array([1]) })).toBeFalsy();
    expect(replacesEntered(withFlag, { details, flag: new Uint8Array([1]) })).toBeFalsy();
  });

  test('is true when a filled detail would change or be emptied', () => {
    expect(replacesEntered(source, { details: { ...details, code: 'nb-NO' }, flag: null })).toBeTruthy();
    expect(replacesEntered(source, { details: { ...details, code: '' }, flag: null })).toBeTruthy();
  });

  test('is true when a chosen flag would change', () => {
    expect(replacesEntered(withFlag, { details: null, flag: new Uint8Array([2]) })).toBeTruthy();
  });
});
