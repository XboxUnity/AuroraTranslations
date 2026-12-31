import { usualCode } from './usualCode';

/** `<code>_<translator>`, or empty until both are known. */
export function suggestFolderName(code: string, translator: string): string {
  const plainCode = usualCode(code.replace(/[^A-Za-z0-9-]/g, ''));
  // Decomposing first keeps the base letter of an accented character.
  const plainTranslator = translator.normalize('NFD').replace(/[^A-Za-z0-9]/g, '');
  if (plainCode === '' || plainTranslator === '') {
    return '';
  }
  return `${plainCode}_${plainTranslator}`;
}
