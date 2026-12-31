const LANGUAGE_CODE = /^[a-z]{2,3}(-[a-z]{4})?(-[a-z]{2})?$/i;
/** How many letters name a region, such as `SE`, and a script, such as `Hant`. */
const REGION_LENGTH = 2;
const SCRIPT_LENGTH = 4;

/**
 * The code in its usual letter case, such as `sv-SE` or `zh-Hant`. Packs hold it in upper case.
 * Anything that is no language code is returned as it is.
 */
export function usualCode(code: string): string {
  if (!LANGUAGE_CODE.test(code)) {
    return code;
  }
  const [language = '', ...rest] = code.toLowerCase().split('-');
  const others = rest.map((part) => {
    switch (part.length) {
      case REGION_LENGTH:
        return part.toUpperCase();
      case SCRIPT_LENGTH:
        return `${part.charAt(0).toUpperCase()}${part.slice(1)}`;
      default:
        return part;
    }
  });
  return [language, ...others].join('-');
}
