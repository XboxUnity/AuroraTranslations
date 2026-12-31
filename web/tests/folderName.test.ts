import { describe, expect, test } from 'vitest';
import { suggestFolderName } from '../src/folderName';

describe('suggestFolderName', () => {
  test('joins the code and the translator', () => {
    expect(suggestFolderName('sv-SE', 'Sopor')).toBe('sv-SE_Sopor');
  });

  test('removes spaces and special characters from the translator', () => {
    expect(suggestFolderName('it-IT', 'Andrew Sugar (XU)!')).toBe('it-IT_AndrewSugarXU');
  });

  test('keeps the base letter of accented characters', () => {
    expect(suggestFolderName('sv-SE', 'Göran Åberg')).toBe('sv-SE_GoranAberg');
  });

  test('writes the code in its usual letter case', () => {
    expect(suggestFolderName('SV-SE', 'Sopor')).toBe('sv-SE_Sopor');
    expect(suggestFolderName('AR', 'mansoor')).toBe('ar_mansoor');
    expect(suggestFolderName('zh-hant', 'RichardLWJ')).toBe('zh-Hant_RichardLWJ');
  });

  test('suggests nothing until both parts are known', () => {
    expect(suggestFolderName('', 'Sopor')).toBe('');
    expect(suggestFolderName('sv-SE', ' !? ')).toBe('');
  });
});
