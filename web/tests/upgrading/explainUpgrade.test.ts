import { expect, test } from 'vitest';
import { explainUpgrade, leftOutLine } from '../../src/upgrading/explainUpgrade';

const summary = {
  carried: 1200,
  changed: 1,
  new: 2,
  severalWays: 3,
  unusable: 0,
  dropped: 0,
  translated: 0,
  texts: 0,
  percent: 0,
};
const COPY = false;
const FILL = true;

test('says what is used, what is left and why', () => {
  expect(explainUpgrade(summary, COPY, { finished: 1200, texts: 1210 }, '0.7')).toEqual({
    used: '1,200 old translations are used',
    whyUsed: 'The English of these texts is the same in Aurora 0.7, so the old translation still fits.',
    left: '10 texts are left for you to translate',
    whyLeft: [
      '2 are new in Aurora 0.7.',
      '1 has other English now. You see the old English and the old translation beside it.',
      '3 were translated in different ways in different places. You see them all and pick the one that fits.',
      '4 were not finished in the old one either.',
    ],
    result: 'The new translation starts 99% finished.',
  });
});

test('says what filling in does to the translation that exists', () => {
  const nothing = { ...summary, carried: 1, changed: 0, new: 0, severalWays: 0 };
  const said = explainUpgrade(nothing, FILL, { finished: 5, texts: 5 }, '0.7');
  expect(said.used).toBe('1 text you had not finished is filled in');
  expect(said.left).toBe('Nothing is left to translate');
  expect(said.whyLeft).toEqual([]);
  expect(said.result).toBe('Your translation for 0.7 is then 100% finished.');
});

test('counts the texts that are gone', () => {
  expect(leftOutLine(1)).toBe('1 old text is not needed any more');
  expect(leftOutLine(94)).toBe('94 old texts are not needed any more');
});
