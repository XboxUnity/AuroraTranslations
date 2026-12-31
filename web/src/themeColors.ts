import type { ThemeColorSet } from './themeColorSet';

const DECLARATION = /--([\w-]+):\s*light-dark\((#[0-9a-f]{6}),\s*(#[0-9a-f]{6})\)/gi;
// The constants of the relative luminance formula in WCAG 2.
const LINEAR_LIMIT = 0.04045;
const LINEAR_DIVISOR = 12.92;
const GAMMA_OFFSET = 0.055;
const GAMMA_DIVISOR = 1.055;
const GAMMA = 2.4;
const RED_WEIGHT = 0.2126;
const GREEN_WEIGHT = 0.7152;
const BLUE_WEIGHT = 0.0722;
const FLARE = 0.05;

/** Reads the `light-dark()` variables of the style sheet. */
export function parseThemeColors(css: string): ThemeColorSet {
  const themes: ThemeColorSet = { light: new Map(), dark: new Map() };
  for (const [, name = '', light = '', dark = ''] of css.matchAll(DECLARATION)) {
    themes.light.set(name, light);
    themes.dark.set(name, dark);
  }
  return themes;
}

function luminance(color: string): number {
  const [red = 0, green = 0, blue = 0] = [1, 3, 5].map((start) => {
    const channel = parseInt(color.slice(start, start + 2), 16) / 255;
    if (channel <= LINEAR_LIMIT) {
      return channel / LINEAR_DIVISOR;
    }
    return ((channel + GAMMA_OFFSET) / GAMMA_DIVISOR) ** GAMMA;
  });
  return RED_WEIGHT * red + GREEN_WEIGHT * green + BLUE_WEIGHT * blue;
}

/** From 1 (the same colour) to 21 (black on white). Colours are `#rrggbb`. */
export function contrastRatio(first: string, second: string): number {
  const [darker = 0, lighter = 0] = [luminance(first), luminance(second)].sort((a, b) => a - b);
  return (lighter + FLARE) / (darker + FLARE);
}
