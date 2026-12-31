import { describe, expect, test } from 'vitest';
import type { PageDocument } from '../../src/pageDocument';
import { upgradedDocument } from '../../src/upgrading/upgradedDocument';
import { fakeCore } from '../fakeCore';

const details = { language: 'Swedish', displayName: 'svenska', code: 'sv-SE', translator: 'Sopor', version: '0.6' };
const newEnglish: [string, string][] = [
  ['A.kept', 'One'],
  ['A.changed', 'Two now'],
  ['A.added', 'Three'],
];
const old: PageDocument = {
  fileName: 'old.xzp',
  english: [
    ['A.kept', 'One'],
    ['A.changed', 'Two'],
    ['A.gone', 'Gone'],
  ],
  source: {
    details,
    strings: [
      ['A.kept', 'Ett'],
      ['A.changed', 'Två'],
      ['A.gone', 'Borta'],
    ],
    flag: new Uint8Array([1]),
  },
  opened: { notes: ['old'] },
};

describe('upgradedDocument', () => {
  test('makes a new copy with its suggestions, and leaves the old one', () => {
    const before = structuredClone(old);
    const { document, summary, leftOut } = upgradedDocument(fakeCore, old, newEnglish, '0.7', undefined);
    expect(old).toEqual(before);
    expect(document.fileName).toBe('old.xzp, upgraded to 0.7');
    expect(document.upgraded).toBe(true);
    expect(document.opened).toBeUndefined();
    expect(document.kept).toBeUndefined();
    expect(document.source.strings).toEqual([
      ['A.kept', 'Ett'],
      ['A.changed', 'Two now'],
      ['A.added', 'Three'],
    ]);
    expect(document.suggestions).toEqual([{ name: 'A.changed', kind: 'changed', oldEnglish: 'Two', texts: ['Två'] }]);
    expect(summary).toMatchObject({ carried: 1, changed: 1, new: 1, dropped: 1 });
    expect(leftOut).toEqual([{ name: 'A.gone', english: 'Gone', text: 'Borta' }]);
  });

  test('leaves what was not marked finished unmarked', () => {
    const drafted = { ...old, finished: [] };
    const { document } = upgradedDocument(fakeCore, drafted, newEnglish, '0.7', undefined);
    expect(document.finished).toEqual([]);
    expect(document.source.strings).toContainEqual(['A.kept', 'Ett']);
  });

  test('leaves a draft unmarked that has another name now', () => {
    const renamed = {
      ...fakeCore,
      upgrade: (...given: Parameters<typeof fakeCore.upgrade>) => {
        const made = fakeCore.upgrade(...given);
        const strings = made.source.strings.map(([name, text]): [string, string] => {
          if (name === 'A.added') {
            return [name, 'Borta'];
          }
          return [name, text];
        });
        const takenFrom: [string, string[]][] = [...made.takenFrom, ['A.added', ['A.gone']]];
        return { ...made, source: { ...made.source, strings }, takenFrom };
      },
    };
    const made = (finished: string[]) =>
      upgradedDocument(renamed, { ...old, finished }, newEnglish, '0.7', undefined).document.finished;
    expect(made(['A.kept'])).toEqual(['A.kept']);
    // Nothing is a draft, so the texts say it themselves.
    expect(made(['A.kept', 'A.gone'])).toBeUndefined();
  });

  test('goes on crediting the translator that a published one is by', () => {
    const published = { folder: 'sv-SE_Sopor', translator: 'Sopor', code: 'sv-SE', contentSha256: 'abc' };
    const { document } = upgradedDocument(fakeCore, { ...old, published }, newEnglish, '0.7', undefined);
    expect(document.published).toEqual({ folder: 'sv-SE_Sopor', translator: 'Sopor', code: 'sv-SE' });
  });

  test('fills a kept one, keeping its place and marking what it filled in as finished', () => {
    const existing: PageDocument = {
      fileName: 'mine',
      english: newEnglish,
      source: {
        details: { ...details, version: '0.7' },
        strings: [
          ['A.kept', 'One'],
          ['A.changed', 'Två nu'],
          ['A.added', 'Three'],
        ],
        flag: new Uint8Array([2]),
      },
      finished: ['A.changed'],
      kept: { id: 'x', folder: 'mine', unsaved: false },
    };
    const { document } = upgradedDocument(fakeCore, old, newEnglish, '0.7', existing);
    expect(document.kept).toEqual({ id: 'x', folder: 'mine', unsaved: true });
    expect(document.finished).toEqual(['A.changed', 'A.kept']);
    expect(document.source.strings).toContainEqual(['A.changed', 'Två nu']);
    expect(document.source.flag).toEqual(new Uint8Array([2]));
  });
});
