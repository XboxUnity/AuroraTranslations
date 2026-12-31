import type { Details } from './core/details';

const REQUIRED = ['language', 'displayName', 'code', 'translator', 'version'] as const;
const OPTIONAL = ['credit', 'source'] as const;
const MARKS = 'sameAsEnglish';

/** Reads a saved `details.json`. `file` is only used in error messages. */
export function parseDetails(file: string, bytes: Uint8Array): Details {
  const unreadable = `${file}: this is not a details file (it cannot be read as JSON).`;
  let value: unknown;
  try {
    value = JSON.parse(new TextDecoder().decode(bytes));
  } catch (error) {
    if (!(error instanceof SyntaxError)) {
      throw error;
    }
    throw new Error(unreadable, { cause: error });
  }
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new Error(unreadable);
  }
  const entries = new Map<string, unknown>(Object.entries(value));
  const known: string[] = [...REQUIRED, ...OPTIONAL, MARKS];
  for (const key of entries.keys()) {
    if (!known.includes(key)) {
      throw new Error(`${file}: "${key}" is not one of the details.`);
    }
  }
  const text = (key: string): string => {
    const entry = entries.get(key);
    if (typeof entry !== 'string') {
      throw new Error(`${file}: "${key}" must be text in quotes.`);
    }
    return entry;
  };
  for (const key of REQUIRED) {
    if (!entries.has(key)) {
      throw new Error(`${file}: "${key}" is missing.`);
    }
  }
  const details: Details = {
    language: text('language'),
    displayName: text('displayName'),
    code: text('code'),
    translator: text('translator'),
    version: text('version'),
  };
  for (const key of OPTIONAL) {
    if ((entries.get(key) ?? '') !== '') {
      details[key] = text(key);
    }
  }
  const marks = entries.get(MARKS) ?? [];
  if (!Array.isArray(marks) || !marks.every((name): name is string => typeof name === 'string')) {
    throw new Error(`${file}: "${MARKS}" must be a list of text names in quotes.`);
  }
  if (marks.length > 0) {
    details.sameAsEnglish = marks;
  }
  return details;
}
