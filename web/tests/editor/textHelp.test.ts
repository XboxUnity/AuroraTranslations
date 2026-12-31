import { describe, expect, test } from 'vitest';
import { findPlaceholders } from '../../src/editor/findPlaceholders';
import { missingPlaceholders, textHelp } from '../../src/editor/textHelp';

const LIST = 'This is a list with one choice per line. Translate each line, and keep the same number of lines in the same order.';
const BREAKS = 'The line breaks are part of how it looks. Keep about the same.';
const SPACES = 'The spaces at the start or end are needed. Keep them.';
const PERCENT = 'This shows one % sign. Keep both.';

describe('the placeholders of a text', () => {
  // The same cases as the check in tool/core decides.
  test.each([
    ['%1$s and %2$d, %s, %.2f, %1$4.2f', ['%1$s', '%2$d', '%s', '%.2f', '%1$4.2f']],
    ['50 % av, 100%-ig, 100%%, %%s', []],
    ['%1$', []],
    ['% 1$s', []],
    ["'%1$s' %I64d %ld %ws", ['%1$s', '%I64d', '%ld', '%ws']],
  ])('are found in %s', (text, expected) => {
    expect(findPlaceholders(text)).toEqual(expected);
  });

  test('are each explained once, with what Aurora puts there', () => {
    const help = textHelp('A.one', '%1$s, %2$d, %3$4.2f and %1$s');
    expect(help.placeholders).toEqual([
      { placeholder: '%1$s', meaning: 'a name or other text', count: 2 },
      { placeholder: '%2$d', meaning: 'a whole number', count: 1 },
      { placeholder: '%3$4.2f', meaning: 'a number with decimals', count: 1 },
    ]);
    expect(help.notes).toEqual([]);
  });

  test('are missing until the translation has each as often as the English', () => {
    const { placeholders } = textHelp('A.one', '%1$s by %2$s, %1$s');
    expect(missingPlaceholders(placeholders, '%2$s: %1$s')).toEqual(['%1$s']);
    expect(missingPlaceholders(placeholders, '%2$s %1$s %1$s')).toEqual([]);
    expect(missingPlaceholders(placeholders, '% 1$s %2$')).toEqual(['%1$s', '%2$s']);
  });
});

describe('what a text needs care with', () => {
  test.each([
    ['A.one', 'Plain words', []],
    ['A.one', '%1$d%%', [PERCENT]],
    ['A.Menu.ItemsText', 'New\r\nCopy\r\n', [LIST]],
    ['A.one', 'Sure?\r\n\r\nYes', [BREAKS]],
    ['A.one', ' - %s', [SPACES]],
    ['A.one', 'Total: ', [SPACES]],
    ['A.Menu.ItemsText', '', []],
    ['A.one', ' ', []],
  ])('%s "%s"', (name, english, notes) => {
    expect(textHelp(name, english).notes).toEqual(notes);
  });

  test('is nothing for a text without English', () => {
    expect(textHelp('A.one', null)).toEqual({ placeholders: [], notes: [] });
  });
});
