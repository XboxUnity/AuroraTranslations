/// <reference types="node" />
import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { parseFlagList, searchFlags } from '../src/flagList';

const real = readFileSync(new URL('../public/flags/sprites.txt', import.meta.url), 'utf8');

describe('parseFlagList', () => {
  test('reads names and positions, with either line ending', () => {
    expect(parseFlagList('n="Unknown" x=0 y=0\r\nn="American Samoa" x=384 y=64')).toEqual([
      { name: 'Unknown', x: 0, y: 0 },
      { name: 'American Samoa', x: 384, y: 64 },
    ]);
  });

  test('reads every line of the real list', () => {
    const lines = real.split('\n').filter((line) => line.trim() !== '');
    expect(parseFlagList(real)).toHaveLength(lines.length);
  });

  test('names the line it cannot read', () => {
    expect(() => parseFlagList('n="Unknown" x=0 y=0\nnonsense')).toThrow('line 2');
  });
});

describe('searchFlags', () => {
  const flags = parseFlagList(real);

  test('ignores case and surrounding spaces', () => {
    expect(searchFlags(flags, '  SWEd ').map((flag) => flag.name)).toEqual(['Sweden']);
  });

  test('gives every flag for an empty search', () => {
    expect(searchFlags(flags, '')).toHaveLength(flags.length);
  });

  test('treats the search as plain text', () => {
    expect(searchFlags(flags, '.*')).toEqual([]);
  });
});
