import type { OtherTexts } from './otherTexts';

/** Another translation, ready to take texts from. */
export interface LoadedTexts extends OtherTexts {
  /** Its language code, which says which way it is written. */
  code: string;
}
