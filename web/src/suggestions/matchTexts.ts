import type { OtherTexts } from './otherTexts';
import type { TextMatch } from './textMatch';

/**
 * Finds in another translation what is there for a text: first under the same name, when the English
 * of both is the same, then wherever the English is exactly the same. Never a guess.
 */
export function matchTexts(other: OtherTexts): (name: string, english: string) => TextMatch {
  const englishByName = new Map(other.english);
  // For each English, how often each translation of it is used.
  const uses = new Map<string, Map<string, number>>();
  for (const [name, english] of other.english) {
    let used = uses.get(english);
    if (used === undefined) {
      used = new Map();
      uses.set(english, used);
    }
    const text = other.translations.get(name);
    if (text !== undefined) {
      used.set(text, (used.get(text) ?? 0) + 1);
    }
  }
  return (name, english) => {
    const used = uses.get(english);
    if (english === '' || used === undefined) {
      return { kind: 'absent' };
    }
    const own = other.translations.get(name);
    if (own !== undefined && englishByName.get(name) === english) {
      return { kind: 'found', by: 'name', texts: [own] };
    }
    if (used.size === 0) {
      return { kind: 'untranslated' };
    }
    const texts = [...used].sort((first, second) => second[1] - first[1]).map(([text]) => text);
    return { kind: 'found', by: 'english', texts };
  };
}
