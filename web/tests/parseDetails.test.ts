import { describe, expect, test } from 'vitest';
import { detailsJson } from '../src/detailsJson';
import { parseDetails } from '../src/parseDetails';

const details = { language: 'Swedish', displayName: 'svenska', code: 'sv-SE', translator: '', version: '0.7' };
const encode = (text: string) => new TextEncoder().encode(text);
const parse = (value: unknown) => parseDetails('details.json', encode(JSON.stringify(value)));

describe('parseDetails', () => {
  test('reads what the page saves', () => {
    const saved = { ...details, credit: 'Åke', source: 'https://example.org' };
    expect(parseDetails('details.json', encode(detailsJson(saved)))).toEqual(saved);
  });

  test('takes an empty optional entry as absent', () => {
    expect(parse({ ...details, credit: null })).toEqual(details);
  });

  test.each([
    ['{', 'details.json: this is not a details file'],
    ['[]', 'details.json: this is not a details file'],
  ])('refuses %s', (content, message) => {
    expect(() => parseDetails('details.json', encode(content))).toThrow(message);
  });

  test('says which entry is wrong', () => {
    expect(() => parse({ ...details, translator: 7 })).toThrow('details.json: "translator" must be text');
    expect(() => parse({ ...details, translator: undefined })).toThrow('details.json: "translator" is missing');
    expect(() => parse({ ...details, colour: 'red' })).toThrow('details.json: "colour" is not one of the details');
  });
});
