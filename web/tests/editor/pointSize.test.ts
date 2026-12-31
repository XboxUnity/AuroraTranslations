import { describe, expect, it } from 'vitest';
import { formatPointSize, parsePointSize, pointSizes, readableName, steppedSize } from '../../src/editor/pointSize';

const NAMES = ['A.B.Label.Text', 'A.B.Label.PointSize', 'A.Menu.ItemsText', 'A.Menu.PointSize', 'A.Lonely.PointSize'];

describe('text sizes', () => {
  it('belong to the text or the list of choices of their control', () => {
    const { sizeOf, textOf } = pointSizes(NAMES);
    expect(sizeOf.get('A.B.Label.Text')).toBe('A.B.Label.PointSize');
    expect(sizeOf.get('A.Menu.ItemsText')).toBe('A.Menu.PointSize');
    expect(textOf.get('A.Menu.PointSize')).toBe('A.Menu.ItemsText');
    expect(textOf.has('A.Lonely.PointSize')).toBe(false);
  });

  it('reads what is stored, with -1 as automatic', () => {
    expect(parsePointSize('27.000000')).toBe(27);
    expect(parsePointSize('29')).toBe(29);
    expect(parsePointSize('-1.000000')).toBeNull();
    expect(parsePointSize('26..000000')).toBe(26);
    expect(parsePointSize('')).toBeNull();
  });

  it('stores the form the files have', () => {
    expect(formatPointSize(27)).toBe('27.000000');
    expect(formatPointSize(null)).toBe('-1.000000');
  });

  it('steps from the English size, or from the common one when that is automatic', () => {
    expect(steppedSize(null, 36, -1)).toBe(35);
    expect(steppedSize(null, null, -1)).toBe(27);
    expect(steppedSize(null, null, 1)).toBe(29);
    expect(steppedSize(10, null, -1)).toBe(10);
    expect(steppedSize(60, null, 1)).toBe(60);
  });

  it('names a value after its control', () => {
    expect(readableName('Aurora_FileManager.FileManager.CommandMenu.PointSize')).toBe(
      'Text size of FileManager.CommandMenu',
    );
    expect(readableName('A.Synopsis.AllowedChars')).toBe('Allowed characters of A.Synopsis');
    expect(readableName('A.B.Text')).toBeNull();
  });
});
