import type { Details } from './core/details';

const INDENT = 2;

export function detailsJson(details: Details): string {
  const everyKey = null;
  return `${JSON.stringify(details, everyKey, INDENT)}\n`;
}
