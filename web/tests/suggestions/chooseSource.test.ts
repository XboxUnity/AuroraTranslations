import { describe, expect, it } from 'vitest';
import { furtherSources, offeredSources, pickedSource } from '../../src/suggestions/chooseSource';
import type { SourceEntry } from '../../src/suggestions/sourceEntry';

function entry(language: string, translator: string, version: string, kept: string | null = null): SourceEntry {
  return { language, translator, version, kept, published: null };
}

const open = { language: 'German', translator: 'saywaking', version: '0.10' };
const all = [
  entry('German', 'saywaking', '0.10'),
  entry('German', 'Other', '0.10'),
  entry('Turkish', 'someone', '0.10', 'id0.10'),
  entry('Turkish', 'someone', '0.9', 'id0.9'),
  entry('Turkish', 'someone', '0.11', 'id0.11'),
  entry('German', 'Nachtgarm', '0.6'),
  entry('German', 'saywaking', '0.6'),
  entry('German', 'Nachtgarm', '0.9'),
  entry('German', 'saywaking', '0.11'),
  entry('French', 'someone', '0.10'),
];
const names = (entries: SourceEntry[]) => entries.map((each) => `${each.language} ${each.translator} ${each.version}`);

describe('which translations are offered', () => {
  it('puts the same language in other versions first, the nearest older before newer ones', () => {
    expect(names(offeredSources(open, all, 'same-language'))).toEqual([
      'German Nachtgarm 0.9',
      'German saywaking 0.6',
      'German Nachtgarm 0.6',
      'German saywaking 0.11',
      'Turkish someone 0.10',
      'Turkish someone 0.9',
      'Turkish someone 0.11',
    ]);
  });

  it('puts the other languages of the same version first when set so', () => {
    expect(names(offeredSources(open, all, 'other-languages'))[0]).toBe('Turkish someone 0.10');
  });

  it('takes the kept one of the same language, translator and version', () => {
    const published = entry('German', 'Say Waking', '0.6');
    const kept = entry('German', 'saywaking', '0.6', 'id');
    expect(offeredSources(open, [published, kept], 'same-language')).toEqual([kept]);
  });

  it('leaves out other languages that are only published, and has the same one by others to pick', () => {
    expect(names(offeredSources(open, all, 'same-language'))).not.toContain('French someone 0.10');
    expect(names(furtherSources(open, all))).toEqual(['German Other 0.10']);
  });

  it('keeps a picked source or none, and otherwise takes the first', () => {
    const offered = offeredSources(open, all, 'same-language');
    const further = furtherSources(open, all);
    expect(pickedSource(offered, further, null)).toBe(offered[0]);
    expect(pickedSource(offered, further, 'none')).toBeNull();
    expect(pickedSource(offered, further, 'turkish|someone|0.9')?.version).toBe('0.9');
    expect(pickedSource(offered, further, 'german|other|0.10')?.translator).toBe('Other');
    expect(pickedSource([], further, null)).toBeNull();
    // One that is gone is as no choice.
    expect(pickedSource(offered, further, 'turkish|someone|0.1')).toBe(offered[0]);
  });
});
