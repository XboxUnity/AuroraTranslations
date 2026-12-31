/** Rounded down, so that 100 means every one, as `percent` in tool/core. */
export function percentTranslated(translated: number, texts: number): number {
  if (texts === 0) {
    return 100;
  }
  return Math.floor((translated * 100) / texts);
}
