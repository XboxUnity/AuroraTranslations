/** Something wrong with a translation, already worded for the translator. */
export interface Problem {
  severity: 'error' | 'warning';
  message: string;
  text: string | null;
}
