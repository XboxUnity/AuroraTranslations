import type { LanguageEntry } from './languageEntry';
import { hasPacks } from './versions';

/** What a translator can choose from. A file with another code still opens and keeps it. */
export const LANGUAGES: LanguageEntry[] = [
  { code: 'af-ZA', name: 'Afrikaans' },
  { code: 'sq-AL', name: 'Albanian' },
  { code: 'ar', name: 'Arabic' },
  { code: 'hy-AM', name: 'Armenian' },
  { code: 'az-AZ', name: 'Azerbaijani' },
  { code: 'eu-ES', name: 'Basque' },
  { code: 'be-BY', name: 'Belarusian' },
  { code: 'bn-BD', name: 'Bengali' },
  { code: 'bs-BA', name: 'Bosnian' },
  { code: 'bg-BG', name: 'Bulgarian' },
  { code: 'ca-ES', name: 'Catalan' },
  { code: 'zh-CHS', name: 'Chinese (Simplified)', onConsole: true, oldVersionsOnly: true },
  { code: 'zh-CHT', name: 'Chinese (Traditional)', onConsole: true, oldVersionsOnly: true },
  { code: 'zh-CN', name: 'Chinese (Simplified)' },
  { code: 'zh-TW', name: 'Chinese (Traditional)' },
  { code: 'hr-HR', name: 'Croatian' },
  { code: 'cs-CZ', name: 'Czech' },
  { code: 'da-DK', name: 'Danish' },
  { code: 'nl-NL', name: 'Dutch', onConsole: true },
  { code: 'en-GB', name: 'English (United Kingdom)' },
  { code: 'et-EE', name: 'Estonian' },
  { code: 'fa-IR', name: 'Farsi' },
  { code: 'fil-PH', name: 'Filipino' },
  { code: 'fi-FI', name: 'Finnish' },
  { code: 'fr-FR', name: 'French', onConsole: true },
  { code: 'fr-CA', name: 'French (Canada)' },
  { code: 'gl-ES', name: 'Galician' },
  { code: 'ka-GE', name: 'Georgian' },
  { code: 'de-DE', name: 'German', onConsole: true },
  { code: 'el-GR', name: 'Greek' },
  { code: 'he-IL', name: 'Hebrew' },
  { code: 'hi-IN', name: 'Hindi' },
  { code: 'hu-HU', name: 'Hungarian' },
  { code: 'is-IS', name: 'Icelandic' },
  { code: 'id-ID', name: 'Indonesian' },
  { code: 'ga-IE', name: 'Irish' },
  { code: 'it-IT', name: 'Italian', onConsole: true },
  { code: 'ja-JP', name: 'Japanese', onConsole: true },
  { code: 'kk-KZ', name: 'Kazakh' },
  { code: 'ko-KR', name: 'Korean', onConsole: true },
  { code: 'lv-LV', name: 'Latvian' },
  { code: 'lt-LT', name: 'Lithuanian' },
  { code: 'mk-MK', name: 'Macedonian' },
  { code: 'ms-MY', name: 'Malay' },
  { code: 'mt-MT', name: 'Maltese' },
  { code: 'mn-MN', name: 'Mongolian' },
  { code: 'nb-NO', name: 'Norwegian', onConsole: true },
  { code: 'pl-PL', name: 'Polish', onConsole: true },
  { code: 'pt-BR', name: 'Portuguese (Brazil)', onConsole: true },
  { code: 'pt-PT', name: 'Portuguese (Portugal)' },
  { code: 'ro-RO', name: 'Romanian' },
  { code: 'ru-RU', name: 'Russian', onConsole: true },
  { code: 'sr-RS', name: 'Serbian' },
  { code: 'sk-SK', name: 'Slovak' },
  { code: 'sl-SI', name: 'Slovenian' },
  { code: 'es-MX', name: 'Spanish (Mexico)' },
  { code: 'es-ES', name: 'Spanish (Spain)', onConsole: true },
  { code: 'sv-SE', name: 'Swedish', onConsole: true },
  { code: 'th-TH', name: 'Thai' },
  { code: 'tr-TR', name: 'Turkish', onConsole: true },
  { code: 'uk-UA', name: 'Ukrainian' },
  { code: 'ur-PK', name: 'Urdu' },
  { code: 'uz-UZ', name: 'Uzbek' },
  { code: 'vi-VN', name: 'Vietnamese' },
  { code: 'cy-GB', name: 'Welsh' },
];

/** Aurora loads only the languages of the console before it had language packs. */
export function loadsConsoleLanguagesOnly(version: string): boolean {
  return !hasPacks(version);
}

export function languagesFor(version: string): LanguageEntry[] {
  if (loadsConsoleLanguagesOnly(version)) {
    return LANGUAGES.filter((entry) => entry.onConsole === true);
  }
  return LANGUAGES.filter((entry) => entry.oldVersionsOnly !== true);
}

export function languageWithCode(code: string): LanguageEntry | undefined {
  return LANGUAGES.find((entry) => entry.code.toLowerCase() === code.trim().toLowerCase());
}
