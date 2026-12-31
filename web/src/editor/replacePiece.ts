/** A part of a text as the list shows it while something is found and replaced. */
export interface ReplacePiece {
  /** `found` is only looked for, `old` goes or has gone, and `new` takes its place. */
  kind: 'same' | 'found' | 'old' | 'new';
  text: string;
}
