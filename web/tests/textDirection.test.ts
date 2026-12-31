import { describe, expect, it } from 'vitest';
import { directionOf, textDirection } from '../src/textDirection';

describe('textDirection', () => {
  it('is right to left for Arabic, Farsi, Hebrew and Urdu, with or without a region', () => {
    for (const code of ['ar', 'AR', 'ar-SA', 'fa', 'fa-IR', 'he-IL', 'HE-IL', 'iw', 'ur_PK']) {
      expect(textDirection(code), code).toBe('rtl');
    }
  });

  it('leaves every other language to the text itself', () => {
    for (const code of ['', 'sv-SE', 'en', 'hu-HU', 'arn', 'fil']) {
      expect(textDirection(code), code).toBe('auto');
    }
  });
});

describe('directionOf', () => {
  it('is right to left for a text with a right-to-left letter, and for an empty one', () => {
    for (const text of ['', 'שלום', 'Aurora بالعربية', '0 از ۰', 'ﺏ']) {
      expect(directionOf(text, 'rtl'), text).toBe('rtl');
    }
  });

  it('is left to right for a text without one, such as English left untranslated', () => {
    for (const text of ['0 of 0', 'Open', '...', '%s', ' ', '١٢']) {
      expect(directionOf(text, 'rtl'), text).toBe('ltr');
    }
  });

  it('leaves the texts of other languages to themselves', () => {
    for (const text of ['', 'Öppna', 'שלום']) {
      expect(directionOf(text, 'auto'), text).toBe('auto');
    }
  });
});
