import type { FileSelection } from './fileSelection';

// Browsers number a file that is saved again, such as `details (1).json`.
const DETAILS_NAME = /^details.*\.json$/i;
const FLAG_NAME = /^flag.*\.png$/i;

function only<F extends { name: string }>(files: F[], kind: string): F | null {
  const [first, second] = files;
  if (first !== undefined && second !== undefined) {
    throw new Error(`Choose only one ${kind} (got ${first.name} and ${second.name}).`);
  }
  return first ?? null;
}

function refusal(name: string): string {
  if (/\.(png|jpe?g|gif|bmp|webp)$/i.test(name)) {
    return `${name}: to use your own picture as the flag, drop it on "Or use your own image".`;
  }
  return `${name}: only .xzp, .xus, .xml, .zip, details.json and flag.png files can be opened.`;
}

/** Tells from their names what the files are. Throws for a set that cannot be opened together. */
export function sortFiles<F extends { name: string }>(files: F[]): FileSelection<F> {
  // A .rar cannot be read, which the core says.
  const whole = files.filter((file) => /\.(xzp|xus|zip|rar)$/i.test(file.name));
  const strings = files.filter((file) => /\.xml$/i.test(file.name));
  const details = files.filter((file) => DETAILS_NAME.test(file.name));
  const flags = files.filter((file) => FLAG_NAME.test(file.name));
  const known = new Set([...whole, ...strings, ...details, ...flags]);
  const unknown = files.find((file) => !known.has(file));
  if (unknown !== undefined) {
    throw new Error(refusal(unknown.name));
  }
  const [file] = whole;
  if (file !== undefined) {
    if (files.length > 1) {
      throw new Error(`${file.name}: open it on its own, without other files.`);
    }
    return { kind: 'file', file };
  }
  const texts = only(strings, 'strings file');
  const rest = { details: only(details, 'details file'), flag: only(flags, 'flag') };
  if (texts !== null) {
    return { kind: 'source', strings: texts, ...rest };
  }
  return { kind: 'parts', ...rest };
}
