import { describe, expect, it } from 'vitest';
import { replacedPieces } from '../../src/editor/replacedPieces';

describe('the parts of a text in which something is replaced', () => {
  it('shows what goes and what takes its place, every time', () => {
    expect(replacedPieces('Disc 1, Disc 2', 'Disc', 'Skiva')).toEqual([
      { kind: 'old', text: 'Disc' },
      { kind: 'new', text: 'Skiva' },
      { kind: 'same', text: ' 1, ' },
      { kind: 'old', text: 'Disc' },
      { kind: 'new', text: 'Skiva' },
      { kind: 'same', text: ' 2' },
    ]);
  });

  it('only shows where it is found without a replacement', () => {
    expect(replacedPieces('En Disc', 'Disc', null)).toEqual([
      { kind: 'same', text: 'En ' },
      { kind: 'found', text: 'Disc' },
    ]);
  });

  it('shows what is taken away', () => {
    expect(replacedPieces('En Disc', ' Disc', '')).toEqual([
      { kind: 'same', text: 'En' },
      { kind: 'old', text: ' Disc' },
    ]);
  });

  it('shortens a long beginning, so that the first change is in sight', () => {
    const [first] = replacedPieces(`${'a'.repeat(100)}Disc`, 'Disc', 'Skiva');
    expect(first).toEqual({ kind: 'same', text: `…${'a'.repeat(24)}` });
  });
});
