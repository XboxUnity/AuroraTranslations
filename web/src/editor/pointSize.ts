import { CREDIT_TEXT } from './creditTextName';

/** `X.PointSize` is the size of the text in `X.Text` or in the list of choices `X.ItemsText`. */
const SIZE_SUFFIX = '.PointSize';
const OWNER_SUFFIXES = ['.Text', '.ItemsText'];
const CHARACTERS_SUFFIX = '.AllowedChars';
/** As the files write it, where the language pack sets no size and the control keeps its own. */
const AUTOMATIC = '-1.000000';
const DECIMALS = 6;
export const SMALLEST_POINT_SIZE = 10;
export const LARGEST_POINT_SIZE = 60;
/** Where stepping starts from automatic when the English sets no size either: the most common one. */
const COMMON_POINT_SIZE = 28;
/** How much of a control's name is shown. */
const NAME_PARTS = 2;

/** The size in `value`, or `null` for automatic. */
export function parsePointSize(value: string): number | null {
  const size = Number.parseFloat(value);
  if (Number.isNaN(size) || size < 0) {
    return null;
  }
  return size;
}

export function formatPointSize(size: number | null): string {
  if (size === null) {
    return AUTOMATIC;
  }
  return size.toFixed(DECIMALS);
}

/** The size one step smaller or larger than `size`, given the English one. */
export function steppedSize(size: number | null, english: number | null, step: number): number {
  const from = size ?? english ?? COMMON_POINT_SIZE;
  return Math.max(SMALLEST_POINT_SIZE, Math.min(LARGEST_POINT_SIZE, Math.round(from) + step));
}

/** Which size goes with which text, both ways. */
export function pointSizes(names: string[]): { sizeOf: Map<string, string>; textOf: Map<string, string> } {
  const known = new Set(names);
  const sizeOf = new Map<string, string>();
  const textOf = new Map<string, string>();
  for (const name of names) {
    const suffix = OWNER_SUFFIXES.find((one) => name.endsWith(one));
    if (suffix === undefined) {
      continue;
    }
    const size = `${name.slice(0, -suffix.length)}${SIZE_SUFFIX}`;
    if (known.has(size)) {
      sizeOf.set(name, size);
      textOf.set(size, name);
    }
  }
  return { sizeOf, textOf };
}

export function isPointSize(name: string): boolean {
  return name.endsWith(SIZE_SUFFIX);
}

/** What a value without an English text is called, or `null` for a text. */
export function readableName(name: string): string | null {
  if (name === CREDIT_TEXT) {
    return 'Who translated it (empty in English)';
  }
  for (const [suffix, words] of [
    [SIZE_SUFFIX, 'Text size of'],
    [CHARACTERS_SUFFIX, 'Allowed characters of'],
  ] as const) {
    if (name.endsWith(suffix)) {
      return `${words} ${name.slice(0, -suffix.length).split('.').slice(-NAME_PARTS).join('.')}`;
    }
  }
  return null;
}
