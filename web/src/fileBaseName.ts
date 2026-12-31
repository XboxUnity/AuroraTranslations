/** What an exported file is called: the folder name, else the language code. */
export function fileBaseName(folder: string, code: string): string {
  return folder || code || 'translation';
}
