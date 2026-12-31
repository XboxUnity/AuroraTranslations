/** What another translation has for one text. */
export type TextMatch =
  | { kind: 'found'; by: 'name' | 'english'; texts: string[] }
  | { kind: 'untranslated' }
  | { kind: 'absent' };
