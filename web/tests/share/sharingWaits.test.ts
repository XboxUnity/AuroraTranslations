import { describe, expect, test } from 'vitest';
import type { Problem } from '../../src/core/problem';
import { sharingWaits } from '../../src/share/sharingWaits';

const details = { language: '', displayName: '', code: '', translator: '', version: '0.1' };
const error: Problem = { severity: 'error', message: 'Something else.', text: null };

describe('sharingWaits', () => {
  test('names all that sharing needs and the file does not', () => {
    expect(sharingWaits(details, '', 1, [error])).toEqual({
      reason:
        "To share it, fill in the language code, the language, the language's own name and the translator under Details.",
      inDetails: true,
    });
  });

  test('asks for the folder name once the code and translator are there', () => {
    const filled = { ...details, code: 'sv-SE', language: 'Swedish', displayName: 'svenska', translator: 'Nils' };
    expect(sharingWaits(filled, '', 0, [error]).reason).toBe('To share it, fill in the folder name under Details.');
  });

  test('points to the list, or says the error that the list does not show', () => {
    const filled = { ...details, code: 'sv-SE', language: 'Swedish', displayName: 'svenska', translator: 'Nils' };
    expect(sharingWaits(filled, 'x', 2, [error]).reason).toBe('Fix the errors under Problems to share it.');
    expect(sharingWaits(filled, 'x', 0, [error])).toEqual({ reason: 'Something else.', inDetails: false });
    expect(sharingWaits(filled, 'x', 0, [])).toEqual({ reason: '', inDetails: false });
  });
});
