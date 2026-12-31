/** What is offered for a text that an upgrade left to do, as `Suggestion` in tool/core. */
export interface UpgradeSuggestion {
  name: string;
  kind: 'changed' | 'severalWays' | 'notUsable';
  /** The English that the old translation was made from, when it changed. */
  oldEnglish: string | null;
  /** The old translations, none when the text was not translated. */
  texts: string[];
}
