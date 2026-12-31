import { describe, expect, it, vi } from 'vitest';
import { parsePublished, parseUsuallySame } from '../../src/published/parsePublished';
import { searchPublished } from '../../src/published/searchPublished';

const entry = {
  version: '0.7',
  folder: 'sv-SE_Sopor',
  file: 'sv-SE_Sopor.xzp',
  details: { language: 'Swedish', displayName: 'svenska', code: 'sv-SE', translator: 'Sopor', version: '0.7' },
};

const listFile = (translations: unknown[]) => JSON.stringify({ usuallySame: { '0.7': ['A.ok'] }, translations });

describe('the published list', () => {
  it('is read with its details', () => {
    expect(parsePublished(listFile([entry]))).toEqual([entry]);
  });

  it('is read with how much is done and what is usually left in English', () => {
    const counted = { ...entry, texts: 10, translated: 9 };
    expect(parsePublished(listFile([counted]))).toEqual([counted]);
    expect(parseUsuallySame(listFile([]), '0.7')).toEqual(['A.ok']);
    expect(parseUsuallySame(listFile([]), '0.6')).toEqual([]);
  });

  it('leaves out an entry it cannot read, says so, and keeps the others', () => {
    const logged = vi.spyOn(console, 'error').mockImplementation(() => {});
    // Names that would lead elsewhere, missing details and something that is no entry at all.
    const bad = [{ folder: '../x' }, { folder: '.x' }, { version: '../0.7' }, { details: {} }, { file: undefined }, { file: '../x.xzp' }, { file: 'x.exe' }];
    const list = [...bad.map((change) => ({ ...entry, ...change })), null, entry];
    expect(parsePublished(listFile(list))).toEqual([entry]);
    expect(logged).toHaveBeenCalledTimes(bad.length + 1);
    logged.mockRestore();
  });

  it('takes the file name of the pack from the list, also a zip', () => {
    const zip = { ...entry, version: '0.1', file: 'sv-SE_Sopor.zip' };
    expect(parsePublished(listFile([zip]))).toEqual([zip]);
  });

  it('refuses a list that is no list', () => {
    expect(() => parsePublished('{}')).toThrow('translations.json');
  });

  it('is searched by language, translator and code', () => {
    for (const wanted of ['swed', 'SVENSKA', 'sopor', 'sv-se', ' ']) {
      expect(searchPublished([entry], wanted), wanted).toHaveLength(1);
    }
    expect(searchPublished([entry], 'german')).toHaveLength(0);
  });
});
