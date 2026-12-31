import type { PlaceholderHelp } from './placeholderHelp';

/** What a translator needs to know about one text. */
export interface TextHelpContent {
  placeholders: PlaceholderHelp[];
  notes: string[];
}
