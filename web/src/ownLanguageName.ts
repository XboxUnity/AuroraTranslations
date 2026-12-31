/** The codes that only Aurora 0.1 and 0.2 use, under the names that browsers know. */
const BROWSER_CODES: Record<string, string> = { 'zh-CHS': 'zh-CN', 'zh-CHT': 'zh-TW' };

/** What a language calls itself, such as `svenska (Sverige)`, or empty when the browser cannot say. */
export function ownLanguageName(code: string): string {
  const known = BROWSER_CODES[code] ?? code;
  if (Intl.DisplayNames.supportedLocalesOf(known).length === 0) {
    return '';
  }
  const names = new Intl.DisplayNames(known, { type: 'language', languageDisplay: 'standard', fallback: 'none' });
  return names.of(known) ?? '';
}
