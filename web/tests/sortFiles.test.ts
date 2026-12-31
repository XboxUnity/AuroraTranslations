import { describe, expect, test } from 'vitest';
import { sortFiles } from '../src/sortFiles';

const file = (name: string) => ({ name });

describe('sortFiles', () => {
  test.each(['a.XZP', 'AuroraLang[SV-SE].xus', 'a.zip', 'a.rar'])('leaves %s to the core', (name) => {
    expect(sortFiles([file(name)])).toEqual({ kind: 'file', file: file(name) });
  });

  test('knows the saved source files, also renamed by the browser', () => {
    const files = [file('flag (1).png'), file('strings.xml'), file('details (2).json')];
    expect(sortFiles(files)).toEqual({ kind: 'source', strings: files[1], details: files[2], flag: files[0] });
  });

  test('knows details or a flag without the texts', () => {
    const flag = file('flag.png');
    expect(sortFiles([flag])).toEqual({ kind: 'parts', details: null, flag });
  });

  test.each([
    [['a.xzp', 'flag.png'], 'a.xzp: open it on its own'],
    [['a.zip', 'flag.png'], 'a.zip: open it on its own'],
    [['a.xml', 'b.xml'], 'b.xml'],
    [['flag.png', 'flag (1).png'], 'flag (1).png'],
    [['photo.png'], 'photo.png: to use your own picture'],
    [['notes.txt'], 'notes.txt'],
  ])('refuses %j', (names, message) => {
    expect(() => sortFiles(names.map(file))).toThrow(message);
  });
});
