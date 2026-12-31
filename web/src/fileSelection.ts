/** What was chosen or dropped together. */
export type FileSelection<F> =
  /** One file with a translation in it, or several. */
  | { kind: 'file'; file: F }
  | { kind: 'source'; strings: F; details: F | null; flag: F | null }
  /** Saved details or flag without the texts, for the open translation. */
  | { kind: 'parts'; details: F | null; flag: F | null };
