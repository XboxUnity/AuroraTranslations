// Aurora's texts use CR LF. A browser's text box only ever holds LF.
const ANY_BREAK = /\r\n?/g;
const BOX_BREAK = /\n/g;
const AURORA_BREAK = '\r\n';

export function toTextBox(text: string): string {
  return text.replace(ANY_BREAK, '\n');
}

/** The text a text box stands for. `original` is what the box was filled with, and stays as it is if unedited. */
export function fromTextBox(value: string, original: string): string {
  if (value === toTextBox(original)) {
    return original;
  }
  return value.replace(BOX_BREAK, AURORA_BREAK);
}
