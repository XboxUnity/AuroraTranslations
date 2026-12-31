/** Where one English text stands in a translation, as `TextState` in tool/core. */
export interface TextState {
  name: string;
  /** There is something to translate in it. */
  counted: boolean;
  translated: boolean;
  /** The translation has it as the English. */
  same: boolean;
}
