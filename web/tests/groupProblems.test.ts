import { describe, expect, test } from 'vitest';
import type { Problem } from '../src/core/problem';
import { groupProblems, MISSING_GROUP_THRESHOLD } from '../src/groupProblems';

function missing(count: number): Problem[] {
  return Array.from({ length: count }, (_, index) => ({ severity: 'error', message: `missing ${index}`, text: `A.${index}` }));
}

const warning: Problem = { severity: 'warning', message: 'careful', text: null };
const other: Problem = { severity: 'error', message: 'no translator', text: null };

describe('groupProblems', () => {
  test('lists errors before warnings and counts both', () => {
    const grouped = groupProblems([warning, other], new Set());
    expect(grouped.listed).toEqual([other, warning]);
    expect([grouped.errors, grouped.warnings]).toEqual([1, 1]);
  });

  test('keeps a few missing texts in the list', () => {
    const grouped = groupProblems(missing(MISSING_GROUP_THRESHOLD), new Set());
    expect(grouped.listed).toHaveLength(MISSING_GROUP_THRESHOLD);
    expect(grouped.missing).toEqual([]);
  });

  test('groups many missing texts and still counts each', () => {
    const count = MISSING_GROUP_THRESHOLD + 1;
    const grouped = groupProblems([...missing(count), other], new Set(['B.1']));
    expect(grouped.listed).toEqual([other]);
    expect(grouped.missing).toHaveLength(count);
    expect(grouped.errors).toBe(count + 1);
  });

  test('does not call a problem missing when the translation has the text', () => {
    const count = MISSING_GROUP_THRESHOLD + 1;
    const problems = missing(count);
    const present = new Set(problems.map((problem) => problem.text ?? ''));
    expect(groupProblems(problems, present).missing).toEqual([]);
  });
});
