import { describe, expect, it } from 'vitest';
import { fromTextBox, toTextBox } from '../../src/editor/lineBreaks';

describe('line breaks', () => {
  it('shows CR LF as the text box does', () => {
    expect(toTextBox('one\r\ntwo\r\n')).toBe('one\ntwo\n');
  });

  it('gives back an untouched text exactly, whatever its line breaks', () => {
    for (const text of ['one\r\ntwo', 'one\ntwo', 'one\rtwo', 'one\r\ntwo\nthree']) {
      expect(fromTextBox(toTextBox(text), text)).toBe(text);
    }
  });

  it('writes an edited text with CR LF', () => {
    expect(fromTextBox('ett\ntvå\n', 'one\r\ntwo\r\n')).toBe('ett\r\ntvå\r\n');
  });
});
