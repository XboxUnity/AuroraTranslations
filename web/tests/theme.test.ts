/// <reference types="node" />
import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { contrastRatio, parseThemeColors } from '../src/themeColors';
import { textColorPairs } from '../src/themePairs';

const css = readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8');
const MINIMUM_CONTRAST = 4.5;

describe('theme colours', () => {
  const themes = parseThemeColors(css);

  test('contrast of black on white is 21 to 1', () => {
    expect(contrastRatio('#000000', '#ffffff')).toBeCloseTo(21, 5);
  });

  test.each(['light', 'dark'] as const)('%s theme: every text pair is readable', (theme) => {
    const tooFaint = textColorPairs.filter(([text, background]) => {
      const textColor = themes[theme].get(text);
      const backgroundColor = themes[theme].get(background);
      if (textColor === undefined || backgroundColor === undefined) {
        return true;
      }
      return contrastRatio(textColor, backgroundColor) < MINIMUM_CONTRAST;
    });
    expect(tooFaint).toEqual([]);
  });

  test('the style sheet has no colour outside the theme variables', () => {
    const outside = css.split('\n').filter((line) => /#[0-9a-f]{3,8}\b|rgba?\(/i.test(line) && !/^\s*--[\w-]+:/.test(line));
    expect(outside).toEqual([]);
  });

  test('placeholder text has its own tested colour', () => {
    const rule = /::placeholder\s*\{[^}]*?(?<![-\w])color:\s*var\(--([\w-]+)\)/.exec(css);
    expect(textColorPairs.map(([text]) => String(text))).toContain(rule?.[1]);
  });

  test('every text colour in the style sheet is in a tested pair', () => {
    const used = [...css.matchAll(/(?<![-\w])color:\s*var\(--([\w-]+)\)/g)].map((match) => match[1]);
    const tested = new Set<string>(textColorPairs.map(([text]) => text));
    expect(used.filter((name) => name !== undefined && !tested.has(name))).toEqual([]);
  });
});
