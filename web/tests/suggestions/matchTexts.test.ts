import { describe, expect, it } from 'vitest';
import { matchTexts } from '../../src/suggestions/matchTexts';

const other = {
  english: [
    ['a.Open.Text', 'Open'],
    ['a.Close.Text', 'Close'],
    ['b.Open.Text', 'Open'],
    ['c.Open.Text', 'Open'],
    ['d.Open.Text', 'Open'],
    ['e.Old.Text', 'Old wording'],
    ['f.Empty.Text', 'Never done'],
  ] as [string, string][],
  translations: new Map([
    ['a.Open.Text', 'Oppna'],
    ['b.Open.Text', 'Visa'],
    ['c.Open.Text', 'Starta'],
    ['d.Open.Text', 'Starta'],
    ['e.Old.Text', 'Gammal'],
  ]),
};

describe('matching texts of another translation', () => {
  const match = matchTexts(other);

  it('goes by the name first, when the English of both is the same', () => {
    expect(match('a.Open.Text', 'Open')).toEqual({ kind: 'found', by: 'name', texts: ['Oppna'] });
  });

  it('then goes by exactly the same English, each translation once and the most used first', () => {
    expect(match('new.Open.Text', 'Open')).toEqual({ kind: 'found', by: 'english', texts: ['Starta', 'Oppna', 'Visa'] });
  });

  it('does not take a text by its name when the English differs there', () => {
    expect(match('e.Old.Text', 'Open')).toEqual({ kind: 'found', by: 'english', texts: ['Starta', 'Oppna', 'Visa'] });
    expect(match('e.Old.Text', 'New wording')).toEqual({ kind: 'absent' });
  });

  it('says when the English is there but not translated', () => {
    expect(match('f.Empty.Text', 'Never done')).toEqual({ kind: 'untranslated' });
  });

  it('does not take English that differs only in letters or spaces', () => {
    expect(match('new.Text', 'open')).toEqual({ kind: 'absent' });
    expect(match('new.Text', 'Open ')).toEqual({ kind: 'absent' });
    expect(match('new.Text', '')).toEqual({ kind: 'absent' });
  });
});
