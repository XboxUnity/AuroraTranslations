import { describe, expect, it } from 'vitest';
import type { Details } from '../../src/core/details';
import { matchingPublished } from '../../src/published/matchPublished';
import type { PublishedTranslation } from '../../src/published/publishedTranslation';

function entry(folder: string, code: string, translator: string, credit?: string): PublishedTranslation {
  const details: Details = { language: 'x', displayName: 'x', code, translator, version: '0.7' };
  if (credit !== undefined) {
    details.credit = credit;
  }
  return { version: '0.7', folder, file: `${folder}.xzp`, details };
}

const list = [
  entry('sv-SE_Sopor', 'SV-SE', 'Sopor'),
  entry('pl-PL_Kolodziejczyk', 'pl-PL', 'Kolodziejczyk', 'Przemysław Kołodziejczyk'),
];

const opened = (code: string, translator: string, credit?: string) =>
  entry('', code, translator, credit).details;

describe('the published translation that opened files belong to', () => {
  it('has the same version, code and translator, however the letters are cased', () => {
    expect(matchingPublished(list, opened('sv-se', 'sopor '))?.folder).toBe('sv-SE_Sopor');
  });

  it('is also found by the name shown in the pack', () => {
    const shown = 'Przemysław Kołodziejczyk';
    expect(matchingPublished(list, opened('pl-PL', shown))?.folder).toBe('pl-PL_Kolodziejczyk');
    expect(matchingPublished(list, opened('pl-PL', 'Przemyslaw', shown))?.folder).toBe('pl-PL_Kolodziejczyk');
  });

  it('is none for another version, code or translator', () => {
    expect(matchingPublished(list, { ...opened('sv-SE', 'Sopor'), version: '0.6' })).toBeNull();
    expect(matchingPublished(list, opened('nb-NO', 'Sopor'))).toBeNull();
    expect(matchingPublished(list, opened('sv-SE', 'Nils'))).toBeNull();
    expect(matchingPublished(list, opened('sv-SE', ''))).toBeNull();
  });

  it('is none when two match', () => {
    const two = [...list, entry('sv-SE_Sopor2', 'sv-SE', 'Sopor')];
    expect(matchingPublished(two, opened('sv-SE', 'Sopor'))).toBeNull();
  });
});
